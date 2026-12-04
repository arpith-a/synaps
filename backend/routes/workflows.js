const express = require('express');
const crypto = require('crypto');
const path = require('path');
const JsonDatabase = require('../utils/jsonDatabase');

const router = express.Router();
const db = new JsonDatabase(path.join(__dirname, '..', 'data', 'workflows.json'));

// ── POST /api/workflows ── Create a new workflow ───────────────────────
router.post('/', async (req, res) => {
  try {
    const { name, description, trigger, actions, requiredIntegrations } = req.body;

    // Validation – name
    if (!name || typeof name !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Field "name" is required and must be a string.'
      });
    }

    // Validation – trigger
    if (!trigger || typeof trigger !== 'object' || Array.isArray(trigger)) {
      return res.status(400).json({
        success: false,
        error: 'Field "trigger" is required and must be an object with "application" and "event".'
      });
    }
    if (!trigger.application || !trigger.event) {
      return res.status(400).json({
        success: false,
        error: 'Field "trigger" must contain "application" and "event" properties.'
      });
    }

    // Validation – actions
    if (!actions || !Array.isArray(actions) || actions.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Field "actions" is required and must be a non-empty array.'
      });
    }

    for (let i = 0; i < actions.length; i++) {
      const a = actions[i];
      if (!a.order && a.order !== 0) {
        return res.status(400).json({
          success: false,
          error: `Action at index ${i} is missing required field "order".`
        });
      }
      if (!a.application) {
        return res.status(400).json({
          success: false,
          error: `Action at index ${i} is missing required field "application".`
        });
      }
      if (!a.action) {
        return res.status(400).json({
          success: false,
          error: `Action at index ${i} is missing required field "action".`
        });
      }
    }

    const workflow = {
      id: crypto.randomUUID(),
      name: name.trim(),
      description: (description && typeof description === 'string') ? description.trim() : '',
      status: 'discovered',
      trigger,
      actions,
      requiredIntegrations: Array.isArray(requiredIntegrations) ? requiredIntegrations : [],
      createdAt: new Date().toISOString()
    };

    await db.add(workflow);

    return res.status(201).json({
      success: true,
      data: workflow
    });
  } catch (err) {
    console.error('[POST /api/workflows] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while creating workflow.'
    });
  }
});

// ── GET /api/workflows ── Retrieve all workflows ───────────────────────
router.get('/', async (req, res) => {
  try {
    const workflows = await db.read();

    return res.status(200).json({
      success: true,
      count: workflows.length,
      data: workflows
    });
  } catch (err) {
    console.error('[GET /api/workflows] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading workflows.'
    });
  }
});

// ── POST /api/workflows/:id/execution-preview ── Preview execution plan ─
router.post('/:id/execution-preview', async (req, res) => {
  try {
    const { buildPreview } = require('../services/executionService');
    const result = await buildPreview(req.params.id);

    if (result.error) {
      return res.status(result.status || 400).json({
        success: false,
        error: result.error,
      });
    }

    return res.status(200).json({
      success: true,
      data: result.data,
    });
  } catch (err) {
    console.error('[POST /api/workflows/:id/execution-preview] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while building execution preview.',
    });
  }
});

// ── POST /api/workflows/:id/execute ── Live controlled execution ───────
router.post('/:id/execute', async (req, res) => {
  try {
    const { executeWorkflow } = require('../services/executionService');
    const { confirm, inputs } = req.body;

    const result = await executeWorkflow(req.params.id, inputs, confirm);

    if (result.error) {
      return res.status(result.status || 400).json({
        success: false,
        error: result.error,
        details: result.details || undefined,
      });
    }

    return res.status(result.status || 201).json({
      success: true,
      data: result.data,
    });
  } catch (err) {
    console.error('[POST /api/workflows/:id/execute] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error during workflow execution.',
    });
  }
});

// ── GET /api/workflows/:id/executions ── Execution history for workflow ─
router.get('/:id/executions', async (req, res) => {
  try {
    const { getWorkflowExecutions } = require('../services/executionService');
    const executions = await getWorkflowExecutions(req.params.id);
    return res.status(200).json({
      success: true,
      count: executions.length,
      data: executions,
    });
  } catch (err) {
    console.error('[GET /api/workflows/:id/executions] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading workflow executions.',
    });
  }
});

// ── GET /api/workflows/:id ── Retrieve single workflow ─────────────────
router.get('/:id', async (req, res) => {
  try {
    const workflow = await db.findOne((w) => w.id === req.params.id);

    if (!workflow) {
      return res.status(404).json({
        success: false,
        error: `Workflow with id "${req.params.id}" not found.`
      });
    }

    return res.status(200).json({
      success: true,
      data: workflow
    });
  } catch (err) {
    console.error('[GET /api/workflows/:id] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading workflow.'
    });
  }
});

// ── POST /api/workflows/:id/approve ── Approve a workflow ──────────────
router.post('/:id/approve', async (req, res) => {
  try {
    const updated = await db.update(
      (w) => w.id === req.params.id,
      (w) => ({
        ...w,
        status: 'approved',
        approvedAt: new Date().toISOString()
      })
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: `Workflow with id "${req.params.id}" not found.`
      });
    }

    return res.status(200).json({
      success: true,
      data: updated
    });
  } catch (err) {
    console.error('[POST /api/workflows/:id/approve] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while approving workflow.'
    });
  }
});

module.exports = router;
