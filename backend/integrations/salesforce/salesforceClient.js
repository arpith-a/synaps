const crypto = require('crypto');
const tokenStore = require('../tokenStore');
const salesforceAuth = require('./salesforceAuth');
const { normalizeRecord } = require('./salesforceNormalizer');

const SALESFORCE_API_VERSION = process.env.SALESFORCE_API_VERSION || 'v59.0';
const DEFAULT_OBJECT_LIMIT = 10;
const MAX_OBJECT_LIMIT = 20;

/**
 * Strict allowlist of queryable objects and permitted fields.
 * Arbitrary SOQL queries from frontend or LLM are strictly forbidden.
 */
const ALLOWED_OBJECTS = {
  Opportunity: {
    fields: ['Id', 'Name', 'StageName', 'Amount', 'CloseDate', 'LastModifiedDate'],
    orderBy: 'LastModifiedDate DESC'
  },
  Account: {
    fields: ['Id', 'Name', 'Type', 'Industry', 'LastModifiedDate'],
    orderBy: 'LastModifiedDate DESC'
  },
  Contact: {
    fields: ['Id', 'Name', 'Email', 'AccountId', 'LastModifiedDate'],
    orderBy: 'LastModifiedDate DESC'
  }
};

/**
 * Perform an authenticated GET request against the authorized Salesforce instance.
 * Automatically refreshes the access token once on 401 Unauthorized.
 */
async function authenticatedGet(endpoint, isRetry = false) {
  const tokenEntry = await tokenStore.getTokens('salesforce');
  if (!tokenEntry || !tokenEntry.tokens || !tokenEntry.tokens.access_token) {
    throw new Error('Salesforce is not connected. Please connect your Salesforce account.');
  }

  const { access_token, refresh_token, instance_url } = tokenEntry.tokens;
  const baseUrl = instance_url || tokenEntry.metadata?.instanceUrl;

  if (!baseUrl) {
    throw new Error('Salesforce instance URL is missing from stored integration tokens.');
  }

  const url = `${baseUrl}${endpoint}`;
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${access_token}`,
      'Content-Type': 'application/json'
    }
  });

  // Handle expired access token
  if (res.status === 401 && !isRetry && refresh_token) {
    console.log('[SalesforceClient] Access token expired. Refreshing token...');
    try {
      const refreshed = await salesforceAuth.refreshAccessToken(refresh_token);
      const updatedTokens = {
        ...tokenEntry.tokens,
        access_token: refreshed.access_token,
        instance_url: refreshed.instance_url || baseUrl
      };

      await tokenStore.saveTokens('salesforce', updatedTokens, tokenEntry.metadata);
      return authenticatedGet(endpoint, true); // Retry once
    } catch (refreshErr) {
      console.error('[SalesforceClient] Token refresh failed:', refreshErr.message);
      throw new Error(`Salesforce authorization expired: ${refreshErr.message}`);
    }
  }

  // Handle API Disabled for Org error
  if (res.status === 403 || res.status === 400) {
    const errorBody = await res.json().catch(() => ({}));
    const firstError = Array.isArray(errorBody) ? errorBody[0] : errorBody;
    const errorCode = firstError?.errorCode;
    const message = firstError?.message || `HTTP ${res.status}`;

    if (errorCode === 'API_DISABLED_FOR_ORG' || message.includes('API is not enabled')) {
      throw new Error(
        'Salesforce REST API is not enabled for this org edition. Please use a free Developer Edition org with API access.'
      );
    }
    throw new Error(`Salesforce API error: ${message}`);
  }

  if (!res.ok) {
    const errorText = await res.text().catch(() => '');
    throw new Error(`Salesforce API error (${res.status}): ${errorText.substring(0, 200)}`);
  }

  return res.json();
}

/**
 * Execute a backend-controlled safe SOQL query.
 * Arbitrary SOQL strings are rejected.
 */
async function queryAllowedObject(objectName, limit = DEFAULT_OBJECT_LIMIT) {
  const config = ALLOWED_OBJECTS[objectName];
  if (!config) {
    throw new Error(`Unsupported Salesforce object: "${objectName}". Permitted objects: ${Object.keys(ALLOWED_OBJECTS).join(', ')}`);
  }

  const boundedLimit = Math.max(1, Math.min(limit, MAX_OBJECT_LIMIT));
  const soql = `SELECT ${config.fields.join(', ')} FROM ${objectName} ORDER BY ${config.orderBy} LIMIT ${boundedLimit}`;
  const endpoint = `/services/data/${SALESFORCE_API_VERSION}/query?q=${encodeURIComponent(soql)}`;

  const data = await authenticatedGet(endpoint);
  return Array.isArray(data.records) ? data.records : [];
}

/**
 * Synchronize recent CRM records across allowlisted objects.
 *
 * @param {Object} options - { limit: number, objects?: Array<string> }
 * @returns {Promise<Object>} { syncId, events, fetched, instanceUrl, orgId }
 */
async function syncRecentRecords(options = {}) {
  const tokenEntry = await tokenStore.getTokens('salesforce');
  if (!tokenEntry) {
    throw new Error('Salesforce is not connected. Please connect your account first.');
  }

  const instanceUrl = tokenEntry.tokens?.instance_url || tokenEntry.metadata?.instanceUrl || 'https://salesforce.com';
  const orgId = tokenEntry.metadata?.orgId || 'org';
  const syncId = crypto.randomUUID();

  // Validate objects to sync
  const targetObjects = Array.isArray(options.objects) && options.objects.length > 0
    ? options.objects.filter((obj) => ALLOWED_OBJECTS[obj])
    : Object.keys(ALLOWED_OBJECTS);

  const limitPerObject = options.limit || DEFAULT_OBJECT_LIMIT;

  console.log(`[SalesforceClient] Starting CRM sync: syncId=${syncId}, objects=${targetObjects.join(', ')}`);

  const events = [];
  let totalFetched = 0;

  for (const objType of targetObjects) {
    try {
      const records = await queryAllowedObject(objType, limitPerObject);
      totalFetched += records.length;

      for (const record of records) {
        const normalized = normalizeRecord(record, objType, {
          syncId,
          orgId,
          instanceUrl
        });
        events.push(normalized);
      }
    } catch (err) {
      console.warn(`[SalesforceClient] Failed to query ${objType}:`, err.message);
      // If API is disabled for the org, re-throw immediately with helpful message
      if (err.message.includes('not enabled for this org')) {
        throw err;
      }
    }
  }

  return {
    syncId,
    events,
    fetched: totalFetched,
    instanceUrl,
    orgId
  };
}

module.exports = {
  syncRecentRecords,
  queryAllowedObject,
  ALLOWED_OBJECTS,
  MAX_OBJECT_LIMIT,
  SALESFORCE_API_VERSION
};
