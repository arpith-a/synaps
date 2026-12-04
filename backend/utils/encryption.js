const crypto = require('crypto');

/**
 * Validate that a string is a 64-character hex string representing exactly 32 bytes.
 */
function validateEncryptionKey(hexKey) {
  if (!hexKey || typeof hexKey !== 'string') {
    return {
      isValid: false,
      error: 'TOKEN_ENCRYPTION_KEY is missing. A 64-character hexadecimal key representing 32 bytes is required.'
    };
  }

  const trimmed = hexKey.trim();
  if (trimmed.length !== 64) {
    return {
      isValid: false,
      error: `TOKEN_ENCRYPTION_KEY must be exactly 64 hexadecimal characters (got ${trimmed.length}). A 32-byte key encoded as hex requires 64 characters.`
    };
  }

  if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return {
      isValid: false,
      error: 'TOKEN_ENCRYPTION_KEY contains invalid hexadecimal characters. It must contain only 0-9 and a-f.'
    };
  }

  const keyBuffer = Buffer.from(trimmed, 'hex');
  if (keyBuffer.length !== 32) {
    return {
      isValid: false,
      error: `Decoded key is ${keyBuffer.length} bytes. AES-256 requires exactly 32 bytes.`
    };
  }

  return {
    isValid: true,
    keyBuffer
  };
}

/**
 * Retrieve and validate the active encryption key from process.env.
 */
function getActiveKey(overrideKey) {
  const hex = overrideKey || process.env.TOKEN_ENCRYPTION_KEY;
  const check = validateEncryptionKey(hex);
  if (!check.isValid) {
    throw new Error(`[Encryption Error] ${check.error}`);
  }
  return check.keyBuffer;
}

/**
 * Encrypt plaintext using AES-256-GCM.
 * Generates a fresh random 12-byte IV for every single encryption.
 *
 * @param {string} plaintext - UTF-8 string to encrypt
 * @param {string} [overrideKey] - Optional 64-hex-char key override (for testing)
 * @returns {Object} { iv: string, authTag: string, ciphertext: string, version: 1 }
 */
function encrypt(plaintext, overrideKey) {
  if (typeof plaintext !== 'string') {
    throw new TypeError('Plaintext to encrypt must be a string.');
  }

  const key = getActiveKey(overrideKey);
  // Fresh 12-byte IV (96 bits recommended for AES-GCM)
  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let ciphertext = cipher.update(plaintext, 'utf8', 'hex');
  ciphertext += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return {
    version: 1,
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    ciphertext
  };
}

/**
 * Decrypt an AES-256-GCM payload.
 *
 * @param {Object} payload - { iv, authTag, ciphertext }
 * @param {string} [overrideKey] - Optional 64-hex-char key override
 * @returns {string} Decrypted UTF-8 string
 */
function decrypt(payload, overrideKey) {
  if (!payload || typeof payload !== 'object') {
    throw new TypeError('Encrypted payload must be an object containing iv, authTag, and ciphertext.');
  }

  const { iv, authTag, ciphertext } = payload;
  if (!iv || !authTag || !ciphertext) {
    throw new Error('Encrypted payload is missing required fields (iv, authTag, ciphertext).');
  }

  const key = getActiveKey(overrideKey);
  const ivBuffer = Buffer.from(iv, 'hex');
  const authTagBuffer = Buffer.from(authTag, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivBuffer);
  decipher.setAuthTag(authTagBuffer);

  let decrypted = decipher.update(ciphertext, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

module.exports = {
  validateEncryptionKey,
  encrypt,
  decrypt
};
