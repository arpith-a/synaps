const FORBIDDEN_FIELDS = new Set([
  '__proto__', 'prototype', 'constructor',
  'webhookUrl', 'webhook_url', 'accessToken', 'access_token',
  'refreshToken', 'refresh_token', 'password', 'apiKey', 'api_key',
  'cookie', 'authorization', 'secret', 'token'
]);

const MAX_MESSAGE_LENGTH = 4000;
const MAX_RECORD_ID_LENGTH = 200;
const MAX_FIELDS_DEPTH = 3;

/**
 * Normalise an application or action string deterministically.
 * trim → lowercase → spaces/hyphens to underscores → collapse repeated underscores
 */
function normalizeIdentifier(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/_+/g, '_');
}

/**
 * Check a plain object (and nested objects) for forbidden field names.
 * Returns the first forbidden field found, or null.
 */
function findForbiddenField(obj, depth = 0) {
  if (depth > MAX_FIELDS_DEPTH || !obj || typeof obj !== 'object') return null;
  for (const key of Object.keys(obj)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_FIELDS.has(lower)) return key;
    if (obj[key] && typeof obj[key] === 'object' && !Array.isArray(obj[key])) {
      const nested = findForbiddenField(obj[key], depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

/**
 * Validate execution inputs for a Mock CRM update_record action.
 */
function validateMockCrmInput(input) {
  const errors = [];
  if (!input) {
    errors.push('Execution input is required for mock_crm:update_record');
    return errors;
  }
  if (!input.recordId || typeof input.recordId !== 'string' || !input.recordId.trim()) {
    errors.push('"recordId" is required and must be a non-empty string');
  } else if (input.recordId.length > MAX_RECORD_ID_LENGTH) {
    errors.push(`"recordId" exceeds maximum length of ${MAX_RECORD_ID_LENGTH}`);
  }
  if (!input.fields || typeof input.fields !== 'object' || Array.isArray(input.fields)) {
    errors.push('"fields" is required and must be a plain object');
  } else {
    if (Object.keys(input.fields).length === 0) {
      errors.push('"fields" must contain at least one field to update');
    }
    const forbidden = findForbiddenField(input.fields);
    if (forbidden) {
      errors.push(`Forbidden field name detected: "${forbidden}"`);
    }
  }
  return errors;
}

/**
 * Validate execution inputs for a Slack send_message action.
 */
function validateSlackInput(input) {
  const errors = [];
  if (!input) {
    errors.push('Execution input is required for slack:send_message');
    return errors;
  }
  if (!input.message || typeof input.message !== 'string' || !input.message.trim()) {
    errors.push('"message" is required and must be a non-empty string');
  } else if (input.message.length > MAX_MESSAGE_LENGTH) {
    errors.push(`"message" exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters`);
  }
  return errors;
}

/**
 * Validate that forbidden input field names are not present at the top level.
 */
function validateInputSafety(input) {
  if (!input || typeof input !== 'object') return [];
  const errors = [];
  const forbidden = findForbiddenField(input);
  if (forbidden) {
    errors.push(`Forbidden execution input field detected: "${forbidden}"`);
  }
  return errors;
}

module.exports = {
  normalizeIdentifier,
  findForbiddenField,
  validateMockCrmInput,
  validateSlackInput,
  validateInputSafety,
  FORBIDDEN_FIELDS,
  MAX_MESSAGE_LENGTH,
  MAX_RECORD_ID_LENGTH,
};
