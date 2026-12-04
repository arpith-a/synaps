const crypto = require('crypto');

const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GMAIL_PROFILE_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/profile';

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
    stateCache.delete(state); // One-time use
    return true;
  }
  return false;
}

/**
 * Check if Google OAuth credentials are configured in backend environment.
 */
function isConfigured() {
  return !!(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    process.env.GOOGLE_CLIENT_ID.trim() &&
    process.env.GOOGLE_CLIENT_SECRET.trim()
  );
}

/**
 * Get configured redirect URI.
 */
function getRedirectUri() {
  return process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/api/integrations/gmail/callback';
}

/**
 * Build Google OAuth 2.0 authorization URL.
 */
function getAuthorizationUrl() {
  if (!isConfigured()) {
    throw new Error('Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend .env.');
  }

  const state = generateState();
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    redirect_uri: getRedirectUri().trim(),
    response_type: 'code',
    scope: GMAIL_READONLY_SCOPE,
    access_type: 'offline', // Requests refresh_token
    prompt: 'consent',       // Ensures refresh_token is returned on repeat authorisations
    state
  });

  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

/**
 * Exchange an OAuth authorization code for access and refresh tokens.
 */
async function exchangeCodeForTokens(code) {
  if (!isConfigured()) {
    throw new Error('Google OAuth is not configured in backend .env.');
  }

  const params = new URLSearchParams({
    code: code.trim(),
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    redirect_uri: getRedirectUri().trim(),
    grant_type: 'authorization_code'
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMsg = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Google token exchange failed: ${errorMsg}`);
  }

  return data;
}

/**
 * Fetch the authenticated user's email address using the access token.
 */
async function getAccountEmail(accessToken) {
  try {
    const res = await fetch(GMAIL_PROFILE_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!res.ok) return null;
    const profile = await res.json().catch(() => null);
    return profile?.emailAddress || null;
  } catch (err) {
    return null;
  }
}

/**
 * Refresh an expired access token using the refresh token.
 */
async function refreshAccessToken(refreshToken) {
  if (!isConfigured()) {
    throw new Error('Google OAuth is not configured in backend .env.');
  }

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID.trim(),
    client_secret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    refresh_token: refreshToken.trim(),
    grant_type: 'refresh_token'
  });

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorMsg = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Failed to refresh Google token: ${errorMsg}`);
  }

  return data;
}

module.exports = {
  isConfigured,
  getAuthorizationUrl,
  validateState,
  exchangeCodeForTokens,
  getAccountEmail,
  refreshAccessToken,
  GMAIL_READONLY_SCOPE
};
