const { MAX_MESSAGE_LENGTH } = require('../utils/executionValidator');

/**
 * Validate input for send_message.
 */
function validate(input) {
  const errors = [];
  if (!input || typeof input !== 'object') {
    errors.push('Input must be an object with a message property');
    return errors;
  }
  if (!input.message || typeof input.message !== 'string' || !input.message.trim()) {
    errors.push('"message" is required and must be a non-empty string');
  } else if (input.message.length > MAX_MESSAGE_LENGTH) {
    errors.push(`"message" exceeds maximum length of ${MAX_MESSAGE_LENGTH} characters`);
  }
  return errors;
}

/**
 * Execute send_message: POST to the backend-configured Slack Incoming Webhook.
 * The webhook URL comes ONLY from process.env.SLACK_WEBHOOK_URL.
 * It is NEVER accepted from workflow JSON or execution inputs.
 */
async function execute(input) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL;

  if (!webhookUrl) {
    return {
      success: false,
      error: 'Slack webhook is not configured. Set SLACK_WEBHOOK_URL in backend .env.',
      configurationMissing: true,
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000); // 10s timeout

    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: input.message.trim() }),
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return {
        success: false,
        error: `Slack returned HTTP ${res.status}: ${body.substring(0, 200)}`,
      };
    }

    return {
      success: true,
      summary: 'Slack message sent successfully',
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      return {
        success: false,
        error: 'Slack webhook request timed out after 10 seconds',
      };
    }
    return {
      success: false,
      error: `Slack webhook failed: ${err.message}`,
    };
  }
}

/**
 * Check if Slack webhook is configured (NEVER reveal the URL).
 */
function checkConfig() {
  const configured = !!process.env.SLACK_WEBHOOK_URL;
  return {
    available: configured,
    reason: configured ? undefined : 'SLACK_WEBHOOK_URL not set in .env',
  };
}

module.exports = { validate, execute, checkConfig };
