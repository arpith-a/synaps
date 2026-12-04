const crypto = require('crypto');
const { isSecretField } = require('./eventPreprocessor');

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const MAX_BATCH_SIZE = 100;
const MAX_APP_NAME_LENGTH = 200;
const MAX_EVENT_TYPE_LENGTH = 200;
const MAX_PAGE_TITLE_LENGTH = 500;
const MAX_URL_LENGTH = 2048;
const MAX_METADATA_STRING_LENGTH = 20000;
const MAX_DEPTH = 5;

/**
 * Check if a string is a valid ISO date string.
 */
function isValidIsoDate(str) {
  if (typeof str !== 'string' || !str) return false;
  const d = new Date(str);
  return !isNaN(d.getTime());
}

/**
 * Recursively sanitize metadata:
 * - Reject prototype pollution keys
 * - Remove secret-like fields completely (secrets never enter storage)
 * - Truncate oversized strings
 * - Enforce recursion depth limit
 */
function sanitizeMetadata(value, depth = 0, visited = new WeakSet()) {
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.length > MAX_METADATA_STRING_LENGTH) {
      return value.substring(0, MAX_METADATA_STRING_LENGTH) + '...[TRUNCATED]';
    }
    return value;
  }

  if (typeof value !== 'object') return value;

  if (depth >= MAX_DEPTH) return '[MAX_DEPTH_REACHED]';

  if (visited.has(value)) return '[CIRCULAR_REMOVED]';
  visited.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMetadata(item, depth + 1, visited));
  }

  const clean = {};
  for (const key of Object.keys(value)) {
    // 1. Prototype pollution guard
    if (DANGEROUS_KEYS.has(key)) {
      continue;
    }
    // 2. Secret removal guard (secrets must NEVER enter logs.json)
    if (isSecretField(key)) {
      continue;
    }
    clean[key] = sanitizeMetadata(value[key], depth + 1, visited);
  }
  return clean;
}

/**
 * Check if an object has prototype pollution keys at any depth.
 */
function hasPrototypePollution(obj, depth = 0) {
  if (depth > MAX_DEPTH || !obj || typeof obj !== 'object') return false;
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (typeof obj[key] === 'object' && obj[key] !== null) {
      if (hasPrototypePollution(obj[key], depth + 1)) return true;
    }
  }
  return false;
}

/**
 * Validate and sanitize a single raw event.
 * Returns { isValid, error, event }
 */
function validateAndSanitizeEvent(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { isValid: false, error: 'Event must be a plain object.' };
  }

  // Check prototype pollution at top level
  if (hasPrototypePollution(raw)) {
    return { isValid: false, error: 'Event contains forbidden prototype keys.' };
  }

  const {
    application,
    eventType,
    pageTitle,
    url,
    source,
    eventKind,
    sessionId,
    syncId,
    sourceEventKey,
    metadata,
    timestamp
  } = raw;

  // 1. Required field: application
  if (!application || typeof application !== 'string' || !application.trim()) {
    return { isValid: false, error: 'Field "application" is required and must be a non-empty string.' };
  }
  if (application.trim().length > MAX_APP_NAME_LENGTH) {
    return { isValid: false, error: `Field "application" exceeds maximum length of ${MAX_APP_NAME_LENGTH}.` };
  }

  // 2. Required field: eventType
  if (!eventType || typeof eventType !== 'string' || !eventType.trim()) {
    return { isValid: false, error: 'Field "eventType" is required and must be a non-empty string.' };
  }
  if (eventType.trim().length > MAX_EVENT_TYPE_LENGTH) {
    return { isValid: false, error: `Field "eventType" exceeds maximum length of ${MAX_EVENT_TYPE_LENGTH}.` };
  }

  // 3. Timestamps: authoritative receivedAt + client timestamp preservation
  const now = new Date().toISOString();
  const eventTimestamp = (timestamp && isValidIsoDate(timestamp)) ? new Date(timestamp).toISOString() : now;

  // 4. Sanitize optional strings with sensible limits
  const cleanTitle = (typeof pageTitle === 'string')
    ? pageTitle.trim().substring(0, MAX_PAGE_TITLE_LENGTH)
    : '';

  const cleanUrl = (typeof url === 'string')
    ? url.trim().substring(0, MAX_URL_LENGTH)
    : '';

  // 5. Provenance validation
  const cleanSource = (typeof source === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(source.trim()))
    ? source.trim()
    : 'manual';

  const cleanEventKind = (typeof eventKind === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(eventKind.trim()))
    ? eventKind.trim()
    : 'user_activity';

  const cleanSessionId = (typeof sessionId === 'string' && sessionId.trim().length <= 100)
    ? sessionId.trim()
    : undefined;

  const cleanSyncId = (typeof syncId === 'string' && syncId.trim().length <= 100)
    ? syncId.trim()
    : undefined;

  const cleanSourceEventKey = (typeof sourceEventKey === 'string' && sourceEventKey.trim().length <= 255)
    ? sourceEventKey.trim()
    : undefined;

  // 6. Metadata validation & secret redaction
  const safeMetadata = (metadata && typeof metadata === 'object' && !Array.isArray(metadata))
    ? sanitizeMetadata(metadata)
    : {};

  const sanitizedEvent = {
    id: crypto.randomUUID(), // Backend is authoritative for IDs
    timestamp: eventTimestamp,
    receivedAt: now,
    application: application.trim(),
    eventType: eventType.trim(),
    source: cleanSource,
    eventKind: cleanEventKind,
    pageTitle: cleanTitle,
    url: cleanUrl,
    metadata: safeMetadata
  };

  if (cleanSessionId) sanitizedEvent.sessionId = cleanSessionId;
  if (cleanSyncId) sanitizedEvent.syncId = cleanSyncId;
  if (cleanSourceEventKey) sanitizedEvent.sourceEventKey = cleanSourceEventKey;

  return {
    isValid: true,
    event: sanitizedEvent
  };
}

/**
 * Validate a batch of events.
 * Returns { isValid, error, events }
 */
function validateBatch(rawBatch) {
  let eventsArray = rawBatch;
  if (rawBatch && typeof rawBatch === 'object' && !Array.isArray(rawBatch)) {
    eventsArray = rawBatch.events;
  }

  if (!Array.isArray(eventsArray)) {
    return { isValid: false, error: 'Batch payload must be an array or an object containing an "events" array.' };
  }

  if (eventsArray.length === 0) {
    return { isValid: false, error: 'Batch array cannot be empty.' };
  }

  if (eventsArray.length > MAX_BATCH_SIZE) {
    return {
      isValid: false,
      error: `Batch size of ${eventsArray.length} exceeds the maximum limit of ${MAX_BATCH_SIZE} events.`
    };
  }

  const sanitizedList = [];
  for (let i = 0; i < eventsArray.length; i++) {
    const check = validateAndSanitizeEvent(eventsArray[i]);
    if (!check.isValid) {
      return {
        isValid: false,
        error: `Event at index ${i} failed validation: ${check.error}`
      };
    }
    sanitizedList.push(check.event);
  }

  return {
    isValid: true,
    events: sanitizedList
  };
}

module.exports = {
  validateAndSanitizeEvent,
  validateBatch,
  sanitizeMetadata,
  hasPrototypePollution,
  MAX_BATCH_SIZE,
  MAX_PAGE_TITLE_LENGTH,
  MAX_URL_LENGTH
};
