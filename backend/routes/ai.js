const express = require('express');
const crypto = require('crypto');
const path = require('path');
const JsonDatabase = require('../utils/jsonDatabase');
const { checkOllamaConnection, generateJSON } = require('../services/ollamaService');
const { preprocessEvents } = require('../utils/eventPreprocessor');
const { validateWorkflow } = require('../utils/workflowValidator');
const { buildDiscoveryPrompt, buildRetryPrompt, buildSchemaRetryPrompt } = require('../prompts/workflowDiscoveryPrompt');

const router = express.Router();

const logsDb = new JsonDatabase(path.join(__dirname, '..', 'data', 'logs.json'));
const workflowsDb = new JsonDatabase(path.join(__dirname, '..', 'data', 'workflows.json'));

const DEFAULT_EVENT_LIMIT = 15;

// ── GET /api/ai/status ── Check Ollama connection ──────────────────────
router.get('/status', async (req, res) => {
  try {
    const result = await checkOllamaConnection();

    if (!result.connected) {
      return res.status(200).json({
        success: false,
        ollama: 'disconnected',
        model: result.model,
        error: result.error || 'Could not connect to Ollama. Make sure Ollama is running.',
      });
    }

    if (!result.modelAvailable) {
      return res.status(200).json({
        success: false,
        ollama: 'connected',
        model: result.model,
        availableModels: result.availableModels,
        error: `Configured Ollama model "${result.model}" is not installed. Run: ollama pull ${result.model}`,
      });
    }

    return res.status(200).json({
      success: true,
      ollama: 'connected',
      model: result.model,
      availableModels: result.availableModels,
    });
  } catch (err) {
    console.error('[GET /api/ai/status] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while checking Ollama status.',
    });
  }
});

// ── POST /api/ai/discover ── Discover workflow from events ─────────────
router.post('/discover', async (req, res) => {
  try {
    console.log('\n══════════════════════════════════════════════');
    console.log('  Workflow discovery started');
    console.log('══════════════════════════════════════════════');

    // ── 1. Resolve events ───────────────────────────────────────────────
    let events;

    if (req.body.useStoredLogs === true) {
      console.log('[Discover] Mode: using stored logs from data/logs.json');
      events = await logsDb.read();
    } else if (Array.isArray(req.body.events)) {
      console.log('[Discover] Mode: using provided events');
      events = req.body.events;
    } else if (req.body.events !== undefined && !Array.isArray(req.body.events)) {
      return res.status(400).json({
        success: false,
        error: 'Field "events" must be an array of activity event objects.',
      });
    } else if (req.body.useStoredLogs !== undefined && req.body.useStoredLogs !== true) {
      return res.status(400).json({
        success: false,
        error: 'Field "useStoredLogs" must be true (boolean) to use stored logs.',
      });
    } else {
      return res.status(400).json({
        success: false,
        error: 'Provide either "events" (array) or "useStoredLogs": true.',
      });
    }

    // ── 2. Check events not empty ───────────────────────────────────────
    if (!Array.isArray(events) || events.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No activity events available for workflow discovery.',
      });
    }

    console.log(`[Discover] Events received: ${events.length}`);

    // ── 3. Apply limit ──────────────────────────────────────────────────
    let limit = DEFAULT_EVENT_LIMIT;
    if (req.body.limit !== undefined) {
      const parsedLimit = parseInt(req.body.limit, 10);
      if (isNaN(parsedLimit) || parsedLimit < 1) {
        return res.status(400).json({
          success: false,
          error: 'Field "limit" must be a positive integer.',
        });
      }
      limit = parsedLimit;
    }

    // Take the most recent N events (sort first, then slice the end)
    if (events.length > limit) {
      // Sort chronologically first so "most recent" is meaningful
      events.sort((a, b) => {
        const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tA - tB;
      });
      events = events.slice(-limit);
      console.log(`[Discover] Limited to most recent ${limit} events`);
    }

    // ── 4. Preprocess events ────────────────────────────────────────────
    const safeEvents = preprocessEvents(events);
    console.log(`[Discover] Events after preprocessing: ${safeEvents.length}`);

    if (safeEvents.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'All events were filtered out during preprocessing.',
      });
    }

    // ── 5. Check Ollama is available ────────────────────────────────────
    const status = await checkOllamaConnection();
    if (!status.connected) {
      return res.status(503).json({
        success: false,
        error: status.error || 'Could not connect to Ollama. Make sure Ollama is running.',
      });
    }
    if (!status.modelAvailable) {
      return res.status(503).json({
        success: false,
        error: `Configured Ollama model "${status.model}" is not installed. Run: ollama pull ${status.model}`,
      });
    }

    console.log(`[Discover] Ollama model: ${status.model}`);

    // ── 6. Build prompts ────────────────────────────────────────────────
    const prompt = buildDiscoveryPrompt(safeEvents);
    const retryPrompt = buildRetryPrompt(safeEvents);

    // ── 7. Call Ollama (with one retry on bad JSON) ─────────────────────
    let parsedWorkflow;
    try {
      parsedWorkflow = await generateJSON(prompt, retryPrompt);
      console.log('[Discover] Ollama response received');
    } catch (err) {
      console.error('[Discover] Ollama generation failed:', err.message);
      return res.status(502).json({
        success: false,
        error: `Ollama generation failed: ${err.message}`,
      });
    }

    // ── 7a. Safe structural diagnostics (never log full response) ──────
    console.log('[Discover] Response top-level keys:', Object.keys(parsedWorkflow));
    console.log('[Discover] Response type:', typeof parsedWorkflow);
    console.log('[Discover] Has "name":', typeof parsedWorkflow.name);
    console.log('[Discover] Has "trigger":', typeof parsedWorkflow.trigger);
    console.log('[Discover] Has "actions":', Array.isArray(parsedWorkflow.actions));
    console.log('[Discover] Has "confidence":', typeof parsedWorkflow.confidence);
    console.log('[Discover] Has "sourceEventIds":', Array.isArray(parsedWorkflow.sourceEventIds));

    // ── 7b. Detect and unwrap common wrapper patterns ──────────────────
    const WRAPPER_KEYS = ['workflow', 'result', 'data', 'response', 'output'];
    const topKeys = Object.keys(parsedWorkflow);
    if (topKeys.length === 1 && WRAPPER_KEYS.includes(topKeys[0])) {
      const inner = parsedWorkflow[topKeys[0]];
      if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
        console.log(`[Discover] Detected wrapper key "${topKeys[0]}" — unwrapping`);
        parsedWorkflow = inner;
        console.log('[Discover] Unwrapped keys:', Object.keys(parsedWorkflow));
      }
    }

    // ── 8. Validate workflow ────────────────────────────────────────────
    let validation = validateWorkflow(parsedWorkflow);

    // ── 8a. ONE corrective retry if valid JSON but invalid schema ──────
    if (!validation.valid) {
      console.warn('[Discover] Workflow validation failed (attempt 1):', validation.errors);
      console.log('[Discover] Attempting corrective schema retry...');

      const schemaRetryPrompt = buildSchemaRetryPrompt(safeEvents, validation.errors);
      try {
        parsedWorkflow = await generateJSON(schemaRetryPrompt, schemaRetryPrompt);
        console.log('[Discover] Corrective retry response received');

        // Safe diagnostics for retry
        console.log('[Discover] Retry top-level keys:', Object.keys(parsedWorkflow));
        console.log('[Discover] Retry has "name":', typeof parsedWorkflow.name);

        // Check for wrapper again
        const retryKeys = Object.keys(parsedWorkflow);
        if (retryKeys.length === 1 && WRAPPER_KEYS.includes(retryKeys[0])) {
          const inner = parsedWorkflow[retryKeys[0]];
          if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
            console.log(`[Discover] Retry: detected wrapper key "${retryKeys[0]}" — unwrapping`);
            parsedWorkflow = inner;
          }
        }

        validation = validateWorkflow(parsedWorkflow);
      } catch (retryErr) {
        console.error('[Discover] Corrective retry failed:', retryErr.message);
        return res.status(422).json({
          success: false,
          error: 'Ollama returned an invalid workflow schema, and the corrective retry also failed.',
          validationErrors: validation.errors,
        });
      }
    }

    // ── 8b. Final validation gate ──────────────────────────────────────
    if (!validation.valid) {
      console.warn('[Discover] Workflow validation failed after corrective retry:', validation.errors);
      return res.status(422).json({
        success: false,
        error: 'Ollama returned a workflow that failed validation even after a corrective retry.',
        validationErrors: validation.errors,
      });
    }

    console.log('[Discover] Workflow validation successful');

    // ── 9. Attach backend-generated fields ──────────────────────────────
    const workflow = {
      ...parsedWorkflow,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      status: 'discovered',
    };

    // ── 10. Save to workflows.json ──────────────────────────────────────
    await workflowsDb.add(workflow);
    console.log(`[Discover] Workflow saved: ${workflow.id}`);
    console.log('══════════════════════════════════════════════\n');

    return res.status(201).json({
      success: true,
      data: workflow,
    });
  } catch (err) {
    console.error('[POST /api/ai/discover] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error during workflow discovery.',
    });
  }
});

module.exports = router;
