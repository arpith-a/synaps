const express = require('express');
const path = require('path');
const JsonDatabase = require('../utils/jsonDatabase');
const { validateAndSanitizeEvent, validateBatch } = require('../utils/logValidator');

const router = express.Router();
const db = new JsonDatabase(path.join(__dirname, '..', 'data', 'logs.json'));

// ── POST /api/logs/batch ── Ingest a batch of activity events ──────────
router.post('/batch', async (req, res) => {
  try {
    const validation = validateBatch(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: validation.error
      });
    }

    const currentLogs = await db.read();
    const existingKeys = new Set(
      currentLogs
        .filter((l) => l.sourceEventKey)
        .map((l) => l.sourceEventKey)
    );

    const toStore = [];
    let duplicatesSkipped = 0;

    for (const event of validation.events) {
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
      await db.write(currentLogs);
    }

    return res.status(201).json({
      success: true,
      count: toStore.length,
      stored: toStore.length,
      duplicatesSkipped,
      data: toStore
    });
  } catch (err) {
    console.error('[POST /api/logs/batch] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while ingesting batch logs.'
    });
  }
});

// ── POST /api/logs ── Create a new activity log ────────────────────────
router.post('/', async (req, res) => {
  try {
    const validation = validateAndSanitizeEvent(req.body);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        error: validation.error
      });
    }

    const event = validation.event;

    // Deduplication check on sourceEventKey
    if (event.sourceEventKey) {
      const existing = await db.findOne((l) => l.sourceEventKey === event.sourceEventKey);
      if (existing) {
        return res.status(200).json({
          success: true,
          duplicate: true,
          message: 'Event with this sourceEventKey already exists.',
          data: existing
        });
      }
    }

    await db.add(event);

    return res.status(201).json({
      success: true,
      data: event
    });
  } catch (err) {
    console.error('[POST /api/logs] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while creating log.'
    });
  }
});

// ── GET /api/logs ── Retrieve all activity logs ────────────────────────
router.get('/', async (req, res) => {
  try {
    const logs = await db.read();

    return res.status(200).json({
      success: true,
      count: logs.length,
      data: logs
    });
  } catch (err) {
    console.error('[GET /api/logs] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading logs.'
    });
  }
});

// ── DELETE /api/logs ── Reset all logs ─────────────────────────────────
router.delete('/', async (req, res) => {
  try {
    await db.reset();

    return res.status(200).json({
      success: true,
      data: [],
      message: 'All logs have been cleared.'
    });
  } catch (err) {
    console.error('[DELETE /api/logs] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while clearing logs.'
    });
  }
});

module.exports = router;
