/**
 * salesforceNormalizer.js
 *
 * Normalizes authorized Salesforce CRM records into standard WorkFlowOS activity events.
 *
 * Requirements:
 *  - Truthful event labeling: eventType is "record_synced" (NOT "record_viewed")
 *  - Provenance: source="salesforce_api", eventKind="application_data"
 *  - Preserves original CRM object timestamps (LastModifiedDate)
 *  - Deterministic sourceEventKey for deduplication: salesforce:ORG:OBJECT:RECORD_ID:LAST_MODIFIED
 *  - Strict sanitization of record fields (removes attributes metadata)
 */

/**
 * Clean CRM fields by stripping Salesforce metadata attributes (like attributes.type, attributes.url).
 */
function sanitizeRecordFields(record) {
  if (!record || typeof record !== 'object') return {};
  const fields = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === 'attributes') continue; // Strip Salesforce internal metadata
    if (key === '__proto__' || key === 'prototype' || key === 'constructor') continue;
    fields[key] = value;
  }
  return fields;
}

/**
 * Normalize a single Salesforce record into a WorkFlowOS activity event.
 *
 * @param {Object} record - Raw record from Salesforce SOQL query
 * @param {string} objectType - 'Opportunity' | 'Account' | 'Contact'
 * @param {Object} context - { syncId: string, orgId: string, instanceUrl: string }
 * @returns {Object} Standardized event object
 */
function normalizeRecord(record, objectType, context = {}) {
  const recordId = record.Id || '';
  const lastModified = record.LastModifiedDate || '';
  const orgId = context.orgId || 'org';
  const instanceUrl = context.instanceUrl || 'https://salesforce.com';

  const cleanFields = sanitizeRecordFields(record);
  const recordName = record.Name || recordId;

  // Format ISO timestamp
  let timestamp = new Date().toISOString();
  if (lastModified) {
    const parsed = new Date(lastModified);
    if (!isNaN(parsed.getTime())) {
      timestamp = parsed.toISOString();
    }
  }

  // Deterministic deduplication key: provider:org:object:recordId:version
  const safeLastModified = lastModified ? lastModified.replace(/[:.]/g, '-') : 'v1';
  const sourceEventKey = `salesforce:${orgId}:${objectType}:${recordId}:${safeLastModified}`;

  return {
    application: 'Salesforce',
    eventType: 'record_synced', // Truthful event naming
    source: 'salesforce_api',
    eventKind: 'application_data',
    syncId: context.syncId || undefined,
    sourceEventKey,
    timestamp,
    pageTitle: `${objectType}: ${recordName}`,
    url: `${instanceUrl}/${recordId}`,
    metadata: {
      objectType,
      recordId,
      recordName,
      lastModifiedDate: lastModified || undefined,
      fields: cleanFields
    }
  };
}

module.exports = {
  normalizeRecord,
  sanitizeRecordFields
};
