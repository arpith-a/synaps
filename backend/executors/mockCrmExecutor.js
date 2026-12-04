const path = require('path');
const fs = require('fs');

const CRM_FILE = path.join(__dirname, '..', 'data', 'mock-crm.json');

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

/**
 * Read Mock CRM data from local JSON file.
 */
function readCrmData() {
  try {
    if (!fs.existsSync(CRM_FILE)) {
      fs.writeFileSync(CRM_FILE, '[]', 'utf-8');
      return [];
    }
    const raw = fs.readFileSync(CRM_FILE, 'utf-8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error('[MockCRM] Error reading CRM data:', err.message);
    return [];
  }
}

/**
 * Write Mock CRM data safely using sync temp-file + rename.
 */
function writeCrmData(data) {
  const tmp = CRM_FILE + '.tmp';
  const json = JSON.stringify(data, null, 2);
  fs.writeFileSync(tmp, json, 'utf-8');
  fs.renameSync(tmp, CRM_FILE);
}

/**
 * Recursively check for dangerous keys in an object.
 */
function hasDangerousKeys(obj, depth = 0) {
  if (depth > 5 || !obj || typeof obj !== 'object') return false;
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
      if (hasDangerousKeys(obj[key], depth + 1)) return true;
    }
  }
  return false;
}

/**
 * Validate execution input for update_record.
 */
function validate(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    errors.push('Input must be an object with recordId and fields');
    return errors;
  }
  if (!input.recordId || typeof input.recordId !== 'string' || !input.recordId.trim()) {
    errors.push('"recordId" is required and must be a non-empty string');
  }
  if (!input.fields || typeof input.fields !== 'object' || Array.isArray(input.fields)) {
    errors.push('"fields" is required and must be a plain object');
  } else {
    if (Object.keys(input.fields).length === 0) {
      errors.push('"fields" must contain at least one field to update');
    }
    if (hasDangerousKeys(input.fields)) {
      errors.push('Fields contain forbidden prototype-pollution keys');
    }
  }
  return errors;
}

/**
 * Execute update_record: find record by ID, merge validated fields.
 */
async function execute(input) {
  const { recordId, fields } = input;

  const data = readCrmData();
  const index = data.findIndex((r) => r.id === recordId.trim());

  if (index === -1) {
    return {
      success: false,
      error: `Mock CRM record with id "${recordId}" not found`,
    };
  }

  // Merge only safe validated fields (do NOT replace id)
  const record = data[index];
  const updatedFields = {};
  for (const [key, value] of Object.entries(fields)) {
    if (DANGEROUS_KEYS.has(key)) continue;
    if (key === 'id') continue; // never allow overwriting the record ID
    updatedFields[key] = value;
  }

  data[index] = { ...record, ...updatedFields };
  writeCrmData(data);

  return {
    success: true,
    summary: `Record "${recordId}" updated successfully`,
    updatedFields: Object.keys(updatedFields),
  };
}

/**
 * Check if Mock CRM is configured and available.
 */
function checkConfig() {
  return { available: true };
}

module.exports = { validate, execute, checkConfig };
