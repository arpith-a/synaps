const crypto = require('crypto');
const tokenStore = require('../tokenStore');
const gmailAuth = require('./gmailAuth');
const { normalizeMessage } = require('./gmailNormalizer');

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const DEFAULT_SYNC_LIMIT = 20;
const MAX_SYNC_LIMIT = 50;

/**
 * Perform an authenticated fetch request against Gmail API with auto-token refresh on 401.
 */
async function authenticatedFetch(endpoint, options = {}, isRetry = false) {
  const tokenEntry = await tokenStore.getTokens('gmail');
  if (!tokenEntry || !tokenEntry.tokens || !tokenEntry.tokens.access_token) {
    throw new Error('Gmail is not connected. Please connect your Google account.');
  }

  let accessToken = tokenEntry.tokens.access_token;
  const refreshToken = tokenEntry.tokens.refresh_token;

  const url = `${GMAIL_API_BASE}${endpoint}`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  const res = await fetch(url, { ...options, headers });

  // If token expired (401) and we have a refresh token, refresh once
  if (res.status === 401 && !isRetry && refreshToken) {
    console.log('[GmailClient] Access token expired. Refreshing token...');
    try {
      const refreshed = await gmailAuth.refreshAccessToken(refreshToken);
      const updatedTokens = {
        ...tokenEntry.tokens,
        access_token: refreshed.access_token,
        expires_in: refreshed.expires_in
      };

      await tokenStore.saveTokens('gmail', updatedTokens, tokenEntry.metadata);
      return authenticatedFetch(endpoint, options, true); // Retry once
    } catch (refreshErr) {
      console.error('[GmailClient] Token refresh failed:', refreshErr.message);
      throw new Error(`Gmail authorization expired: ${refreshErr.message}`);
    }
  }

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    const message = errorBody.error?.message || `HTTP ${res.status}`;
    throw new Error(`Gmail API error (${res.status}): ${message}`);
  }

  return res.json();
}

/**
 * Fetch a list of recent message IDs.
 */
async function fetchMessageList(limit = DEFAULT_SYNC_LIMIT) {
  const boundedLimit = Math.max(1, Math.min(limit, MAX_SYNC_LIMIT));
  const data = await authenticatedFetch(`/messages?maxResults=${boundedLimit}`);
  return Array.isArray(data.messages) ? data.messages : [];
}

/**
 * Fetch full payload for a single message.
 */
async function fetchMessageDetail(messageId) {
  return authenticatedFetch(`/messages/${encodeURIComponent(messageId)}?format=full`);
}

/**
 * Synchronize recent messages and convert them to normalized activity events.
 *
 * @param {Object} options - { limit: number }
 * @returns {Promise<Object>} { syncId, events, fetched, accountEmail }
 */
async function syncRecentMessages(options = {}) {
  const tokenEntry = await tokenStore.getTokens('gmail');
  if (!tokenEntry) {
    throw new Error('Gmail is not connected. Please connect your account first.');
  }

  const accountEmail = tokenEntry.metadata?.account || 'connected_account';
  const syncId = crypto.randomUUID();
  const limit = options.limit || DEFAULT_SYNC_LIMIT;

  console.log(`[GmailClient] Starting sync: syncId=${syncId}, limit=${limit}, account=${accountEmail}`);

  const messageList = await fetchMessageList(limit);
  console.log(`[GmailClient] Found ${messageList.length} recent messages to sync.`);

  const events = [];
  for (const item of messageList) {
    try {
      const fullMessage = await fetchMessageDetail(item.id);
      const normalized = normalizeMessage(fullMessage, {
        syncId,
        accountEmail
      });
      events.push(normalized);
    } catch (msgErr) {
      console.warn(`[GmailClient] Skipping message ${item.id}:`, msgErr.message);
    }
  }

  return {
    syncId,
    events,
    fetched: messageList.length,
    accountEmail
  };
}

module.exports = {
  syncRecentMessages,
  fetchMessageList,
  fetchMessageDetail,
  MAX_SYNC_LIMIT
};
