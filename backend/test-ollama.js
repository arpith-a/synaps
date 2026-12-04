/**
 * test-ollama.js
 *
 * Standalone script to verify Ollama is running and the configured model works.
 *
 * Usage:
 *   node test-ollama.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const OLLAMA_BASE_URL = (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, '');
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:7b';

async function main() {
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║        Ollama Connection Test                ║');
  console.log('╚══════════════════════════════════════════════╝');
  console.log();
  console.log(`  Ollama URL:       ${OLLAMA_BASE_URL}`);
  console.log(`  Configured model: ${OLLAMA_MODEL}`);
  console.log();

  // ── Step 1: Check connection ──────────────────────────────────────────
  console.log('Step 1: Checking Ollama connection...');
  try {
    const tagRes = await fetch(`${OLLAMA_BASE_URL}/api/tags`, {
      signal: AbortSignal.timeout(10000),
    });

    if (!tagRes.ok) {
      console.error(`  ✗ Ollama responded with HTTP ${tagRes.status}`);
      process.exit(1);
    }

    console.log('  ✓ Ollama connection: OK');

    const tagBody = await tagRes.json();
    const models = (tagBody.models || []).map((m) => m.name || m.model || '');
    console.log(`  ✓ Installed models: ${models.length > 0 ? models.join(', ') : '(none)'}`);

    // ── Step 2: Check model availability ────────────────────────────────
    console.log();
    console.log('Step 2: Checking configured model...');
    const modelAvailable = models.some((m) => {
      const mLower = m.toLowerCase();
      const configLower = OLLAMA_MODEL.toLowerCase();
      return mLower === configLower || mLower.startsWith(configLower);
    });

    if (modelAvailable) {
      console.log(`  ✓ Model available: YES (${OLLAMA_MODEL})`);
    } else {
      console.error(`  ✗ Model "${OLLAMA_MODEL}" is NOT installed.`);
      console.error(`    Run: ollama pull ${OLLAMA_MODEL}`);
      console.error();
      console.error(`    Available models: ${models.join(', ') || '(none)'}`);
      process.exit(1);
    }

    // ── Step 3: Test JSON generation ────────────────────────────────────
    console.log();
    console.log('Step 3: Testing JSON generation...');
    console.log('  Sending test prompt to Ollama (this may take a moment)...');

    const genRes = await fetch(`${OLLAMA_BASE_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt: 'Return a JSON object with exactly one field named "status" whose value is the string "ok". Do not include any other text.',
        stream: false,
        format: 'json',
      }),
      signal: AbortSignal.timeout(60000), // 1-minute timeout for generation
    });

    if (!genRes.ok) {
      const errText = await genRes.text().catch(() => '');
      console.error(`  ✗ Ollama generation returned HTTP ${genRes.status}: ${errText}`);
      process.exit(1);
    }

    const genBody = await genRes.json();

    if (!genBody.response) {
      console.error('  ✗ Ollama response did not contain a "response" field.');
      process.exit(1);
    }

    console.log(`  ✓ Ollama response received`);

    // Parse JSON
    let parsed;
    try {
      let cleaned = genBody.response.trim();
      if (cleaned.startsWith('```json')) cleaned = cleaned.slice(7);
      else if (cleaned.startsWith('```')) cleaned = cleaned.slice(3);
      if (cleaned.endsWith('```')) cleaned = cleaned.slice(0, -3);
      cleaned = cleaned.trim();
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error('  ✗ Failed to parse model output as JSON.');
      console.error(`    Raw output: ${genBody.response.substring(0, 300)}`);
      process.exit(1);
    }

    if (parsed.status === 'ok') {
      console.log('  ✓ JSON generation: OK');
      console.log(`  ✓ Parsed result: ${JSON.stringify(parsed)}`);
    } else {
      console.log(`  ⚠ JSON parsed but unexpected content: ${JSON.stringify(parsed)}`);
      console.log('    (This is acceptable — the model returned valid JSON)');
    }

    // ── Summary ─────────────────────────────────────────────────────────
    console.log();
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║  ✅ All tests passed!                        ║');
    console.log('╚══════════════════════════════════════════════╝');
    console.log();
    console.log(`  Ollama connection: OK`);
    console.log(`  Configured model:  ${OLLAMA_MODEL}`);
    console.log(`  Model available:   YES`);
    console.log(`  JSON generation:   OK`);
    console.log();
    console.log('  You can now start the backend with: npm run dev');
    console.log();

  } catch (err) {
    if (err.name === 'TimeoutError' || err.code === 'UND_ERR_CONNECT_TIMEOUT') {
      console.error();
      console.error('  ✗ Connection timed out.');
      console.error(`    Make sure Ollama is running at: ${OLLAMA_BASE_URL}`);
      console.error('    Start Ollama with: ollama serve');
    } else if (err.cause && err.cause.code === 'ECONNREFUSED') {
      console.error();
      console.error('  ✗ Connection refused.');
      console.error(`    Ollama is not running at: ${OLLAMA_BASE_URL}`);
      console.error('    Start Ollama with: ollama serve');
    } else {
      console.error();
      console.error(`  ✗ Error: ${err.message}`);
    }
    console.error();
    console.error('  Make sure:');
    console.error('    1. Ollama is installed: https://ollama.ai');
    console.error(`    2. Ollama is running: ollama serve`);
    console.error(`    3. Model is pulled: ollama pull ${OLLAMA_MODEL}`);
    process.exit(1);
  }
}

main();
