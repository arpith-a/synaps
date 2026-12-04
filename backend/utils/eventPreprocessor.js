/**
 * eventPreprocessor.js
 *
 * Creates LLM-safe copies of activity events before sending to Ollama.
 *
 * Features:
 *  - Deep-clones events (never mutates originals)
 *  - Sorts events chronologically by timestamp
 *  - Recursively redacts authentication secrets
 *  - Truncates strings longer than 1,000 characters
 *  - Max recursion depth of 5 levels
 *  - Circular-reference detection via WeakSet
 */

// ── Secret field names (lowercase for case-insensitive matching) ────────
const SECRET_FIELD_NAMES = new Set([
  'password',
  'passwd',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'authorization',
  'cookie',
  'cookies',
  'sessiontoken',
  'session_token',
  'apikey',
  'api_key',
  'clientsecret',
  'client_secret',
  'secret',
]);

const MAX_STRING_LENGTH = 1000;
const MAX_DEPTH = 5;
const TRUNCATION_SUFFIX = '...[TRUNCATED]';

/**
 * Check whether a field name is a secret (case-insensitive).
 */
function isSecretField(fieldName) {
  if (typeof fieldName !== 'string') return false;
  return SECRET_FIELD_NAMES.has(fieldName.toLowerCase());
}

/**
 * Recursively process a value:
 *  - Redact secret fields
 *  - Truncate long strings
 *  - Respect max depth
 *  - Detect circular references
 *
 * @param {*} value       - The value to process
 * @param {number} depth  - Current recursion depth
 * @param {WeakSet} visited - Tracks visited objects for circular-reference detection
 * @returns {*} A safe copy of the value
 */
function processSafe(value, depth, visited) {
  // Null / undefined
  if (value === null || value === undefined) {
    return value;
  }

  // Strings — truncate if too long
  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      return value.substring(0, MAX_STRING_LENGTH) + TRUNCATION_SUFFIX;
    }
    return value;
  }

  // Primitives — pass through
  if (typeof value !== 'object') {
    return value;
  }

  // Depth limit reached
  if (depth >= MAX_DEPTH) {
    return '[MAX_DEPTH_REACHED]';
  }

  // Circular-reference detection
  if (visited.has(value)) {
    return '[CIRCULAR_REFERENCE_REMOVED]';
  }
  visited.add(value);

  // Arrays
  if (Array.isArray(value)) {
    return value.map((item) => processSafe(item, depth + 1, visited));
  }

  // Objects
  const result = {};
  for (const key of Object.keys(value)) {
    // Skip secret fields entirely
    if (isSecretField(key)) {
      result[key] = '[REDACTED]';
      continue;
    }
    result[key] = processSafe(value[key], depth + 1, visited);
  }
  return result;
}

/**
 * Preprocess an array of events for safe LLM consumption.
 *
 * @param {Array} events - Raw activity events
 * @returns {Array} Sorted, redacted, truncated copies
 */
function preprocessEvents(events) {
  if (!Array.isArray(events) || events.length === 0) {
    return [];
  }

  // 1. Deep-clone via JSON round-trip (breaks any accidental references)
  let cloned;
  try {
    cloned = JSON.parse(JSON.stringify(events));
  } catch (err) {
    console.error('[EventPreprocessor] Failed to clone events:', err.message);
    return [];
  }

  // 2. Sort chronologically by timestamp
  cloned.sort((a, b) => {
    const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return tA - tB;
  });

  // 3. Normalize optional fields
  cloned = cloned.map((event) => ({
    id: event.id || '',
    timestamp: event.timestamp || '',
    application: event.application || '',
    eventType: event.eventType || '',
    pageTitle: event.pageTitle || '',
    url: event.url || '',
    metadata: (event.metadata && typeof event.metadata === 'object' && !Array.isArray(event.metadata))
      ? event.metadata
      : {},
    // Preserve any extra fields the event might carry
    ...event,
  }));

  // 4. Recursively redact secrets, truncate strings, protect depth
  const safeCopies = cloned.map((event) => {
    const visited = new WeakSet();
    return processSafe(event, 0, visited);
  });

  return safeCopies;
}

module.exports = {
  preprocessEvents,
  isSecretField,       // exported for testing
  processSafe,         // exported for testing
  MAX_STRING_LENGTH,
  MAX_DEPTH,
};
