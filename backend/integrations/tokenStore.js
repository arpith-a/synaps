const path = require('path');
const JsonDatabase = require('../utils/jsonDatabase');
const { encrypt, decrypt, validateEncryptionKey } = require('../utils/encryption');

const TOKENS_FILE = path.join(__dirname, '..', 'data', 'integration-tokens.json');
const db = new JsonDatabase(TOKENS_FILE);

/**
 * Check if the token encryption key is properly configured.
 */
function isEncryptionConfigured() {
  const check = validateEncryptionKey(process.env.TOKEN_ENCRYPTION_KEY);
  return check.isValid;
}

/**
 * Store encrypted tokens for a specific provider.
 *
 * @param {string} provider - 'gmail' | 'salesforce'
 * @param {Object} tokenData - Tokens object (access_token, refresh_token, etc.)
 * @param {Object} [metadata] - Non-sensitive metadata (account email, instanceUrl)
 */
async function saveTokens(provider, tokenData, metadata = {}) {
  if (!isEncryptionConfigured()) {
    throw new Error('Cannot save tokens: TOKEN_ENCRYPTION_KEY is missing or invalid in backend .env.');
  }

  const normalizedProvider = provider.trim().toLowerCase();
  const serialized = JSON.stringify(tokenData);
  const encryptedPayload = encrypt(serialized);

  const existingEntries = await db.read();
  const index = existingEntries.findIndex((e) => e.provider === normalizedProvider);

  const newEntry = {
    provider: normalizedProvider,
    encrypted: encryptedPayload,
    account: metadata.account || undefined,
    instanceUrl: metadata.instanceUrl || undefined,
    updatedAt: new Date().toISOString()
  };

  if (index >= 0) {
    existingEntries[index] = newEntry;
  } else {
    existingEntries.push(newEntry);
  }

  await db.write(existingEntries);
  return { success: true, provider: normalizedProvider };
}

/**
 * Retrieve and decrypt tokens for a specific provider.
 *
 * @param {string} provider - 'gmail' | 'salesforce'
 * @returns {Object|null} Decrypted tokens object or null if not found
 */
async function getTokens(provider) {
  if (!isEncryptionConfigured()) {
    return null;
  }

  const normalizedProvider = provider.trim().toLowerCase();
  const entry = await db.findOne((e) => e.provider === normalizedProvider);
  if (!entry || !entry.encrypted) {
    return null;
  }

  try {
    const decryptedJson = decrypt(entry.encrypted);
    const tokens = JSON.parse(decryptedJson);
    return {
      tokens,
      metadata: {
        account: entry.account,
        instanceUrl: entry.instanceUrl,
        updatedAt: entry.updatedAt
      }
    };
  } catch (err) {
    console.error(`[TokenStore] Failed to decrypt tokens for ${provider}:`, err.message);
    return null;
  }
}

/**
 * Check if tokens exist for a provider without decrypting.
 *
 * @param {string} provider - 'gmail' | 'salesforce'
 * @returns {Promise<boolean>}
 */
async function hasTokens(provider) {
  const normalizedProvider = provider.trim().toLowerCase();
  const entry = await db.findOne((e) => e.provider === normalizedProvider);
  return !!(entry && entry.encrypted);
}

/**
 * Delete stored tokens for a provider (e.g. on disconnect).
 * Does NOT delete logs or workflows.
 *
 * @param {string} provider - 'gmail' | 'salesforce'
 * @returns {Promise<boolean>} True if removed, false if not found
 */
async function deleteTokens(provider) {
  const normalizedProvider = provider.trim().toLowerCase();
  const existingEntries = await db.read();
  const filtered = existingEntries.filter((e) => e.provider !== normalizedProvider);

  if (filtered.length !== existingEntries.length) {
    await db.write(filtered);
    return true;
  }
  return false;
}

/**
 * Get safe public status for a provider (NEVER exposes tokens).
 *
 * @param {string} provider - 'gmail' | 'salesforce'
 */
async function getPublicStatus(provider) {
  const normalizedProvider = provider.trim().toLowerCase();
  const entry = await db.findOne((e) => e.provider === normalizedProvider);

  if (!entry) {
    return {
      configured: isEncryptionConfigured(),
      connected: false
    };
  }

  return {
    configured: isEncryptionConfigured(),
    connected: true,
    account: entry.account || undefined,
    instanceUrl: entry.instanceUrl || undefined,
    lastConnectedAt: entry.updatedAt
  };
}

module.exports = {
  isEncryptionConfigured,
  saveTokens,
  getTokens,
  hasTokens,
  deleteTokens,
  getPublicStatus
};
