const express = require('express');
const path = require('path');
const gmailAuth = require('../integrations/gmail/gmailAuth');
const gmailClient = require('../integrations/gmail/gmailClient');
const salesforceAuth = require('../integrations/salesforce/salesforceAuth');
const salesforceClient = require('../integrations/salesforce/salesforceClient');
const tokenStore = require('../integrations/tokenStore');
const JsonDatabase = require('../utils/jsonDatabase');

const logsDb = new JsonDatabase(path.join(__dirname, '..', 'data', 'logs.json'));

const router = express.Router();

const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:5173';

// ── GET /api/integrations/status ── Unified Integrations Status ────────
router.get('/status', async (req, res) => {
  try {
    const gmailStatus = await tokenStore.getPublicStatus('gmail');
    const salesforceStatus = await tokenStore.getPublicStatus('salesforce');

    return res.status(200).json({
      success: true,
      data: {
        gmail: {
          configured: gmailAuth.isConfigured(),
          connected: gmailStatus.connected,
          account: gmailStatus.account || null,
          lastConnectedAt: gmailStatus.lastConnectedAt || null
        },
        salesforce: {
          configured: salesforceAuth.isConfigured(),
          connected: salesforceStatus.connected,
          account: salesforceStatus.account || null,
          instanceUrl: salesforceStatus.instanceUrl || null,
          lastConnectedAt: salesforceStatus.lastConnectedAt || null
        }
      }
    });
  } catch (err) {
    console.error('[GET /api/integrations/status] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve integration status.'
    });
  }
});

// ── GET /api/integrations/gmail/status ── Gmail-Specific Status ─────────
router.get('/gmail/status', async (req, res) => {
  try {
    const publicStatus = await tokenStore.getPublicStatus('gmail');
    return res.status(200).json({
      success: true,
      data: {
        configured: gmailAuth.isConfigured(),
        connected: publicStatus.connected,
        account: publicStatus.account || null,
        lastConnectedAt: publicStatus.lastConnectedAt || null
      }
    });
  } catch (err) {
    console.error('[GET /api/integrations/gmail/status] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to check Gmail integration status.'
    });
  }
});

// ── GET /api/integrations/gmail/connect ── Start Google OAuth ───────────
router.get('/gmail/connect', (req, res) => {
  try {
    if (!gmailAuth.isConfigured()) {
      return res.status(400).json({
        success: false,
        error: 'Google OAuth is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend .env.'
      });
    }

    const authUrl = gmailAuth.getAuthorizationUrl();
    return res.redirect(authUrl);
  } catch (err) {
    console.error('[GET /api/integrations/gmail/connect] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

// ── GET /api/integrations/gmail/callback ── Google OAuth Callback ──────
router.get('/gmail/callback', async (req, res) => {
  const { code, state, error } = req.query;

  // 1. User denied consent or provider error
  if (error) {
    console.warn('[Gmail OAuth] Authorization denied by user:', error);
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=gmail&status=error&message=${encodeURIComponent(error)}`);
  }

  // 2. Validate state token (CSRF defense)
  if (!state || !gmailAuth.validateState(state)) {
    console.warn('[Gmail OAuth] State token mismatch or expired.');
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=gmail&status=error&message=Invalid+or+expired+OAuth+state`);
  }

  // 3. Validate presence of code
  if (!code) {
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=gmail&status=error&message=Missing+authorization+code`);
  }

  try {
    // 4. Exchange code for tokens
    const tokens = await gmailAuth.exchangeCodeForTokens(code);

    // 5. Get authenticated account identity
    const accountEmail = await gmailAuth.getAccountEmail(tokens.access_token);

    // 6. Encrypt & persist tokens in backend tokenStore
    await tokenStore.saveTokens('gmail', tokens, {
      account: accountEmail || undefined
    });

    console.log(`[Gmail OAuth] Connected successfully for account: ${accountEmail || 'Unknown'}`);

    // 7. Safe redirect to frontend (NEVER pass tokens in URL!)
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=gmail&status=connected`);
  } catch (err) {
    console.error('[Gmail OAuth] Callback handling failed:', err.message);
    return res.redirect(
      `${FRONTEND_ORIGIN}/?integration=gmail&status=error&message=${encodeURIComponent(err.message)}`
    );
  }
});

// ── POST /api/integrations/gmail/disconnect ── Disconnect Gmail ─────────
router.post('/gmail/disconnect', async (req, res) => {
  try {
    const removed = await tokenStore.deleteTokens('gmail');
    return res.status(200).json({
      success: true,
      removed,
      message: 'Gmail integration disconnected successfully. Tokens deleted.'
    });
  } catch (err) {
    console.error('[POST /api/integrations/gmail/disconnect] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to disconnect Gmail integration.'
    });
  }
});

// ── POST /api/integrations/gmail/sync ── Sync recent emails ───────────
router.post('/gmail/sync', async (req, res) => {
  try {
    const hasAccess = await tokenStore.hasTokens('gmail');
    if (!hasAccess) {
      return res.status(400).json({
        success: false,
        error: 'Gmail is not connected. Please authorize your Google account first.'
      });
    }

    const limit = parseInt(req.body?.limit, 10) || 20;
    const syncResult = await gmailClient.syncRecentMessages({ limit });

    // Deduplicate against existing logs using sourceEventKey
    const currentLogs = await logsDb.read();
    const existingKeys = new Set(
      currentLogs
        .filter((l) => l.sourceEventKey)
        .map((l) => l.sourceEventKey)
    );

    const toStore = [];
    let duplicatesSkipped = 0;

    for (const event of syncResult.events) {
      if (event.sourceEventKey && existingKeys.has(event.sourceEventKey)) {
        duplicatesSkipped++;
        continue;
      }
      if (event.sourceEventKey) {
        existingKeys.add(event.sourceEventKey);
      }
      toStore.push(event);
    }

    if (toStore.length > 0) {
      currentLogs.push(...toStore);
      await logsDb.write(currentLogs);
    }

    return res.status(200).json({
      success: true,
      data: {
        syncId: syncResult.syncId,
        provider: 'gmail',
        account: syncResult.accountEmail,
        fetched: syncResult.fetched,
        stored: toStore.length,
        duplicatesSkipped,
        completedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('[POST /api/integrations/gmail/sync] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: `Gmail sync failed: ${err.message}`
    });
  }
});

// ── GET /api/integrations/salesforce/status ── Salesforce Status ──────
router.get('/salesforce/status', async (req, res) => {
  try {
    const publicStatus = await tokenStore.getPublicStatus('salesforce');
    return res.status(200).json({
      success: true,
      data: {
        configured: salesforceAuth.isConfigured(),
        connected: publicStatus.connected,
        account: publicStatus.account || null,
        instanceUrl: publicStatus.instanceUrl || null,
        lastConnectedAt: publicStatus.lastConnectedAt || null
      }
    });
  } catch (err) {
    console.error('[GET /api/integrations/salesforce/status] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to check Salesforce integration status.'
    });
  }
});

// ── GET /api/integrations/salesforce/connect ── Start Salesforce OAuth ─
router.get('/salesforce/connect', (req, res) => {
  try {
    if (!salesforceAuth.isConfigured()) {
      return res.status(400).json({
        success: false,
        error: 'Salesforce OAuth is not configured. Add SALESFORCE_CLIENT_ID and SALESFORCE_CLIENT_SECRET to backend .env.'
      });
    }

    const authUrl = salesforceAuth.getAuthorizationUrl();
    return res.redirect(authUrl);
  } catch (err) {
    console.error('[GET /api/integrations/salesforce/connect] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: err.message
    });
  }
});

// ── GET /api/integrations/salesforce/callback ── Salesforce OAuth Callback ─
router.get('/salesforce/callback', async (req, res) => {
  const { code, state, error, error_description } = req.query;

  // 1. User denied consent or provider error
  if (error) {
    console.warn('[Salesforce OAuth] Authorization error:', error, error_description);
    const msg = error_description || error;
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=salesforce&status=error&message=${encodeURIComponent(msg)}`);
  }

  // 2. Validate state token (CSRF defense)
  if (!state || !salesforceAuth.validateState(state)) {
    console.warn('[Salesforce OAuth] State token mismatch or expired.');
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=salesforce&status=error&message=Invalid+or+expired+OAuth+state`);
  }

  // 3. Validate presence of code
  if (!code) {
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=salesforce&status=error&message=Missing+authorization+code`);
  }

  try {
    // 4. Exchange code for tokens
    const tokens = await salesforceAuth.exchangeCodeForTokens(code);

    // 5. Get authenticated org/user identity
    const identity = await salesforceAuth.getOrgIdentity(tokens.id, tokens.access_token);

    // 6. Encrypt & persist tokens in backend tokenStore
    await tokenStore.saveTokens('salesforce', tokens, {
      account: identity?.username || 'salesforce_user',
      instanceUrl: tokens.instance_url,
      orgId: identity?.organizationId
    });

    console.log(`[Salesforce OAuth] Connected successfully. Instance: ${tokens.instance_url}, Org: ${identity?.organizationId || 'Unknown'}`);

    // 7. Safe redirect to frontend (NEVER pass tokens in URL!)
    return res.redirect(`${FRONTEND_ORIGIN}/?integration=salesforce&status=connected`);
  } catch (err) {
    console.error('[Salesforce OAuth] Callback handling failed:', err.message);
    return res.redirect(
      `${FRONTEND_ORIGIN}/?integration=salesforce&status=error&message=${encodeURIComponent(err.message)}`
    );
  }
});

// ── POST /api/integrations/salesforce/disconnect ── Disconnect Salesforce ─
router.post('/salesforce/disconnect', async (req, res) => {
  try {
    const removed = await tokenStore.deleteTokens('salesforce');
    return res.status(200).json({
      success: true,
      removed,
      message: 'Salesforce integration disconnected successfully. Tokens deleted.'
    });
  } catch (err) {
    console.error('[POST /api/integrations/salesforce/disconnect] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to disconnect Salesforce integration.'
    });
  }
});

// ── POST /api/integrations/salesforce/sync ── Sync recent CRM records ───
router.post('/salesforce/sync', async (req, res) => {
  try {
    const hasAccess = await tokenStore.hasTokens('salesforce');
    if (!hasAccess) {
      return res.status(400).json({
        success: false,
        error: 'Salesforce is not connected. Please authorize your Salesforce account first.'
      });
    }

    const limit = parseInt(req.body?.limit, 10) || 10;
    const objects = Array.isArray(req.body?.objects) ? req.body.objects : undefined;

    const syncResult = await salesforceClient.syncRecentRecords({ limit, objects });

    // Deduplicate against existing logs using sourceEventKey
    const currentLogs = await logsDb.read();
    const existingKeys = new Set(
      currentLogs
        .filter((l) => l.sourceEventKey)
        .map((l) => l.sourceEventKey)
    );

    const toStore = [];
    let duplicatesSkipped = 0;

    for (const event of syncResult.events) {
      if (event.sourceEventKey && existingKeys.has(event.sourceEventKey)) {
        duplicatesSkipped++;
        continue;
      }
      if (event.sourceEventKey) {
        existingKeys.add(event.sourceEventKey);
      }
      toStore.push(event);
    }

    if (toStore.length > 0) {
      currentLogs.push(...toStore);
      await logsDb.write(currentLogs);
    }

    return res.status(200).json({
      success: true,
      data: {
        syncId: syncResult.syncId,
        provider: 'salesforce',
        instanceUrl: syncResult.instanceUrl,
        fetched: syncResult.fetched,
        stored: toStore.length,
        duplicatesSkipped,
        completedAt: new Date().toISOString()
      }
    });
  } catch (err) {
    console.error('[POST /api/integrations/salesforce/sync] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: `Salesforce sync failed: ${err.message}`
    });
  }
});

module.exports = router;
