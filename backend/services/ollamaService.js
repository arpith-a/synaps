/**
 * ollamaService.js
 *
 * Reusable service for communicating with a local Ollama instance.
 * Reads configuration from environment variables:
 *   OLLAMA_BASE_URL  (default: http://localhost:11434)
 *   OLLAMA_MODEL     (default: qwen2.5:7b)
 */

function getConfig() {
  return {
    baseUrl: (process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/+$/, ''),
    model: process.env.OLLAMA_MODEL || 'qwen2.5:7b',
  };
}

/**
 * Check whether Ollama is reachable and whether the configured model is available.
 *
 * @returns {Object} { connected, modelAvailable, model, availableModels?, error? }
 */
async function checkOllamaConnection() {
  const { baseUrl, model } = getConfig();

  try {
    const res = await fetch(`${baseUrl}/api/tags`, {
      method: 'GET',
      signal: AbortSignal.timeout(10000), // 10-second timeout
    });

    if (!res.ok) {
      return {
        connected: false,
        modelAvailable: false,
        model,
        error: `Ollama responded with HTTP ${res.status}.`,
      };
    }

    const body = await res.json();
    const models = (body.models || []).map((m) => m.name || m.model || '');

    // Check if configured model matches any installed model
    // Ollama often lists models as "qwen2.5:7b" but also accepts "qwen2.5:7b"
    const modelAvailable = models.some((m) => {
      const mLower = m.toLowerCase();
      const configLower = model.toLowerCase();
      return mLower === configLower || mLower.startsWith(configLower);
    });

    return {
      connected: true,
      modelAvailable,
      model,
      availableModels: models,
    };
  } catch (err) {
    return {
      connected: false,
      modelAvailable: false,
      model,
      error: `Could not connect to Ollama at ${baseUrl}. Make sure Ollama is running. (${err.message})`,
    };
  }
}

/**
 * Send a prompt to Ollama and receive a JSON response.
 *
 * @param {string} prompt - The full prompt text
 * @returns {string} The raw response text from the model
 * @throws {Error} If Ollama is unreachable or returns an error
 */
async function generateCompletion(prompt) {
  const { baseUrl, model } = getConfig();

  const requestBody = {
    model,
    prompt,
    stream: false,
    format: 'json',
  };

  console.log(`[OllamaService] Sending request to ${baseUrl}/api/generate (model: ${model})`);

  const res = await fetch(`${baseUrl}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(300000), // 5-minute timeout for local generation
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Ollama returned HTTP ${res.status}: ${errorText}`);
  }

  const body = await res.json();

  if (!body.response) {
    throw new Error('Ollama response did not contain a "response" field.');
  }

  return body.response;
}

/**
 * Clean common markdown fences from model output before JSON.parse().
 *
 * @param {string} raw - Raw model output string
 * @returns {string} Cleaned string ready for JSON.parse()
 */
function cleanJsonResponse(raw) {
  let cleaned = raw.trim();

  // Remove leading ```json or ``` fence
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.slice(7);
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.slice(3);
  }

  // Remove trailing ``` fence
  if (cleaned.endsWith('```')) {
    cleaned = cleaned.slice(0, -3);
  }

  return cleaned.trim();
}

/**
 * High-level: generate a workflow from a prompt, with one retry on invalid JSON.
 *
 * @param {string} prompt       - The initial prompt
 * @param {string} retryPrompt  - The retry prompt if first attempt fails JSON parsing
 * @returns {Object} Parsed JSON object from the model
 * @throws {Error} If both attempts fail
 */
async function generateJSON(prompt, retryPrompt) {
  // ── Attempt 1 ─────────────────────────────────────────────────────────
  let rawResponse;
  try {
    rawResponse = await generateCompletion(prompt);
    console.log('[OllamaService] Ollama response received (attempt 1)');
    const cleaned = cleanJsonResponse(rawResponse);
    const parsed = JSON.parse(cleaned);
    console.log('[OllamaService] JSON parsing successful (attempt 1)');
    return parsed;
  } catch (firstError) {
    // If the error is NOT a JSON parse error, rethrow immediately
    if (!(firstError instanceof SyntaxError)) {
      throw firstError;
    }

    console.warn('[OllamaService] Attempt 1 returned invalid JSON. Retrying...');
  }

  // ── Attempt 2 (retry) ─────────────────────────────────────────────────
  try {
    rawResponse = await generateCompletion(retryPrompt);
    console.log('[OllamaService] Ollama response received (attempt 2 — retry)');
    const cleaned = cleanJsonResponse(rawResponse);
    const parsed = JSON.parse(cleaned);
    console.log('[OllamaService] JSON parsing successful (attempt 2)');
    return parsed;
  } catch (secondError) {
    if (secondError instanceof SyntaxError) {
      throw new Error(
        'Ollama returned invalid JSON on both attempts. ' +
        'The model may not support structured JSON output reliably. ' +
        `Last raw output (first 500 chars): ${(rawResponse || '').substring(0, 500)}`
      );
    }
    throw secondError;
  }
}

module.exports = {
  getConfig,
  checkOllamaConnection,
  generateCompletion,
  generateJSON,
  cleanJsonResponse,
};
