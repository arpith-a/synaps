/**
 * gmailNormalizer.js
 *
 * Normalizes authorized Gmail API messages into standard WorkFlowOS activity events.
 *
 * Requirements:
 *  - Truthful event labeling: eventType is "message_synced" (NOT "email_opened")
 *  - Provenance: source="gmail_api", eventKind="application_data"
 *  - Recursive MIME part extraction preferring text/plain
 *  - Strips HTML if text/plain is not present
 *  - Bounded body length (max 10,000 characters)
 *  - Attachment metadata ONLY (filename, mimeType, size) - NEVER download file bytes
 *  - Deterministic sourceEventKey for deduplication
 */

const MAX_BODY_LENGTH = 10000;
const MAX_MIME_DEPTH = 5;

/**
 * Safely decode Base64 / Base64URL string to UTF-8.
 */
function decodeBase64(encodedStr) {
  if (!encodedStr || typeof encodedStr !== 'string') return '';
  try {
    // Replace URL-safe characters
    const standardBase64 = encodedStr
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    return Buffer.from(standardBase64, 'base64').toString('utf8');
  } catch (err) {
    return '';
  }
}

/**
 * Cleanly strip HTML tags and decode basic entities to readable plain text.
 */
function stripHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .trim();
}

/**
 * Recursively parse message payload to find text content and attachment metadata.
 */
function extractMimeContent(payload, depth = 0) {
  const result = {
    plainText: '',
    htmlText: '',
    attachments: []
  };

  if (!payload || depth > MAX_MIME_DEPTH) return result;

  const mimeType = (payload.mimeType || '').toLowerCase();
  const filename = payload.filename || '';
  const body = payload.body || {};

  // Check if this part is an attachment
  if (filename && body.attachmentId) {
    result.attachments.push({
      filename: filename.substring(0, 255),
      mimeType: mimeType || 'application/octet-stream',
      sizeBytes: body.size || 0,
      attachmentId: body.attachmentId
    });
  }

  // Extract body content if present in this part
  if (body.data) {
    const decoded = decodeBase64(body.data);
    if (mimeType.includes('text/plain')) {
      result.plainText += decoded;
    } else if (mimeType.includes('text/html')) {
      result.htmlText += decoded;
    }
  }

  // Recurse into nested parts
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      const child = extractMimeContent(part, depth + 1);
      if (child.plainText) result.plainText += (result.plainText ? '\n' : '') + child.plainText;
      if (child.htmlText) result.htmlText += (result.htmlText ? '\n' : '') + child.htmlText;
      if (child.attachments.length > 0) result.attachments.push(...child.attachments);
    }
  }

  return result;
}

/**
 * Extract specific header value by name (case-insensitive).
 */
function getHeader(headers, name) {
  if (!Array.isArray(headers)) return '';
  const lower = name.toLowerCase();
  const found = headers.find((h) => h.name && h.name.toLowerCase() === lower);
  return found ? found.value : '';
}

/**
 * Normalize a single Gmail message object into a WorkFlowOS activity event.
 *
 * @param {Object} message - Raw message object from Gmail API
 * @param {Object} context - { syncId: string, accountEmail: string }
 * @returns {Object} Standardized event object
 */
function normalizeMessage(message, context = {}) {
  const payload = message.payload || {};
  const headers = payload.headers || [];

  const messageId = message.id || '';
  const threadId = message.threadId || '';
  const subject = getHeader(headers, 'Subject') || '(No Subject)';
  const sender = getHeader(headers, 'From');
  const recipientTo = getHeader(headers, 'To');
  const recipientCc = getHeader(headers, 'Cc');
  const dateHeader = getHeader(headers, 'Date');

  // Parse recipients into clean array
  const recipients = [];
  if (recipientTo) {
    recipients.push(...recipientTo.split(',').map((r) => r.trim()).filter(Boolean));
  }
  if (recipientCc) {
    recipients.push(...recipientCc.split(',').map((r) => r.trim()).filter(Boolean));
  }

  // Extract MIME parts
  const mimeContent = extractMimeContent(payload);

  // Prefer plain text; fallback to stripped HTML
  let rawBody = mimeContent.plainText;
  if (!rawBody && mimeContent.htmlText) {
    rawBody = stripHtml(mimeContent.htmlText);
  }

  let bodyText = (rawBody || message.snippet || '').trim();
  let bodyTruncated = false;

  if (bodyText.length > MAX_BODY_LENGTH) {
    bodyText = bodyText.substring(0, MAX_BODY_LENGTH) + '...[TRUNCATED]';
    bodyTruncated = true;
  }

  // Convert internalDate (epoch ms) to ISO timestamp
  let eventTime = new Date().toISOString();
  if (message.internalDate) {
    const epoch = parseInt(message.internalDate, 10);
    if (!isNaN(epoch) && epoch > 0) {
      eventTime = new Date(epoch).toISOString();
    }
  } else if (dateHeader) {
    const parsed = new Date(dateHeader);
    if (!isNaN(parsed.getTime())) {
      eventTime = parsed.toISOString();
    }
  }

  const account = context.accountEmail || 'default';
  const sourceEventKey = `gmail:${account}:${messageId}`;

  return {
    application: 'Gmail',
    eventType: 'message_synced', // Truthful event naming
    source: 'gmail_api',
    eventKind: 'application_data',
    syncId: context.syncId || undefined,
    sourceEventKey,
    timestamp: eventTime,
    pageTitle: subject,
    url: `https://mail.google.com/mail/u/0/#inbox/${messageId}`,
    metadata: {
      messageId,
      threadId,
      sender,
      recipients,
      subject,
      bodyText,
      bodyTruncated,
      dateHeader,
      internalDate: message.internalDate || undefined,
      attachments: mimeContent.attachments
    }
  };
}

module.exports = {
  normalizeMessage,
  extractMimeContent,
  stripHtml,
  decodeBase64,
  MAX_BODY_LENGTH
};
