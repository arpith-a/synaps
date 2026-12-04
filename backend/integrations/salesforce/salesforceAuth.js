const crypto = require('crypto');

const DEFAULT_LOGIN_URL = 'https://login.salesforce.com';

// CSRF State storage with 10-minute TTL
const stateCache = new Map();
const STATE_TTL_MS = 10 * 60 * 1000;

function cleanExpiredStates() {
  const now = Date.now();
  for (const [state, info] of stateCache.entries()) {
    if (now - info.createdAt > STATE_TTL_MS) {
      stateCache.delete(state);
    }
  }
}

/**
 * Generate a cryptographically random OAuth state token.
 */
function generateState() {
  cleanExpiredStates();
  const state = crypto.randomBytes(24).toString('hex');
  stateCache.set(state, { createdAt: Date.now() });
  return state;
}

/**
 * Validate and consume a state token (one-time use).
 */
function validateState(state) {
  cleanExpiredStates();
  if (!state || typeof state !== 'string') return false;
  const exists = stateCache.has(state);
  if (exists) {
    stateCache.delete(state);
    return true;
  }
  return false;
}

/**
 * Check if Salesforce credentials are configured in backend environment.
 */
function isConfigured() {
  return !!(
    process.env.SALESFORCE_CLIENT_ID &&
    process.env.SALESFORCE_CLIENT_SECRET &&
    process.env.SALESFORCE_CLIENT_ID.trim() &&
    process.env.SALESFORCE_CLIENT_SECRET.trim()
  );
}

function getLoginUrl() {
  return (process.env.SALESFORCE_LOGIN_URL || DEFAULT_LOGIN_URL).trim();
}

function getRedirectUri() {
  return process.env.SALESFORCE_REDIRECT_URI || 'http://localhost:3000/api/integrations/salesforce/callback';
}

/**
 * Build Salesforce OAuth 2.0 Web Server authorization URL.
 */
function getAuthorizationUrl() {
  if (!isConfigured()) {
    throw new Error('Salesforce OAuth is not configured. Set SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET in backend .env.');
  }

  const state = generateState();
  const loginUrl = getLoginUrl();

  const params = new URLSearchParams({
    client_id: process.env.SALESFORCE_CLIENT_ID.trim(),
    redirect_uri: getRedirectUri().trim(),
    response_type: 'code',
    state,
    prompt: 'consent'
  });

  return `${loginUrl}/services/oauth2/authorize?${params.toString()}`;
}

/**
 * Exchange an OAuth authorization code for Salesforce access and refresh tokens.
 */
async function exchangeCodeForTokens(code) {
  if (!isConfigured()) {
    throw new Error('Salesforce OAuth is not configured in backend .env.');
  }

  const loginUrl = getLoginUrl();
  const tokenEndpoint = `${loginUrl}/services/oauth2/token`;

  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code: code.trim(),
    client_id: process.env.SALESFORCE_CLIENT_ID.trim(),
    client_secret: process.env.SALESFORCE_CLIENT_SECRET.trim(),
    redirect_uri: getRedirectUri().trim()
  });

  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMsg = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Salesforce token exchange failed: ${errorMsg}`);
  }

  return data;
}

/**
 * Refresh an expired Salesforce access token using the refresh token.
 */
async function refreshAccessToken(refreshToken) {
  if (!isConfigured()) {
    throw new Error('Salesforce OAuth is not configured in backend .env.');
  }

  const loginUrl = getLoginUrl();
  const tokenEndpoint = `${loginUrl}/services/oauth2/token`;

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken.trim(),
    client_id: process.env.SALESFORCE_CLIENT_ID.trim(),
    client_secret: process.env.SALESFORCE_CLIENT_SECRET.trim()
  });

  const res = await fetch(tokenEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMsg = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Failed to refresh Salesforce token: ${errorMsg}`);
  }

  return data;
}

/**
 * Query Salesforce user identity endpoint to retrieve username and orgId.
 */
async function getOrgIdentity(identityUrl, accessToken) {
  if (!identityUrl) return null;
  try {
    const res = await fetch(identityUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!res.ok) return null;
    const info = await res.json().catch(() => null);
    return {
      username: info?.username || null,
      organizationId: info?.organization_id || null,
      displayName: info?.display_name || null
    };
  } catch (err) {
    return null;
  }
}

module.exports = {
  isConfigured,
  getAuthorizationUrl,
  validateState,
  exchangeCodeForTokens,
  refreshAccessToken,
  getOrgIdentity,
  getLoginUrl,
  getRedirectUri
};
