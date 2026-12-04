const express = require('express');
const {
  buildPreview,
  executeWorkflow,
  getAllExecutions,
  getExecutionById,
  getWorkflowExecutions,
} = require('../services/executionService');
const { getCapabilities } = require('../executors/executorRegistry');

const router = express.Router();

// ── GET /api/execution-capabilities ── Safe capability check ───────────
router.get('/capabilities', async (req, res) => {
  try {
    const capabilities = getCapabilities();
    return res.status(200).json({
      success: true,
      data: capabilities,
    });
  } catch (err) {
    console.error('[GET /api/execution-capabilities] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while checking execution capabilities.',
    });
  }
});

// ── GET /api/executions ── List all execution history ──────────────────
router.get('/', async (req, res) => {
  try {
    const executions = await getAllExecutions();
    return res.status(200).json({
      success: true,
      count: executions.length,
      data: executions,
    });
  } catch (err) {
    console.error('[GET /api/executions] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading executions.',
    });
  }
});

// ── GET /api/executions/:id ── Get a single execution ──────────────────
router.get('/:id', async (req, res) => {
  try {
    const execution = await getExecutionById(req.params.id);
    if (!execution) {
      return res.status(404).json({
        success: false,
        error: `Execution with id "${req.params.id}" not found.`,
      });
    }
    return res.status(200).json({
      success: true,
      data: execution,
    });
  } catch (err) {
    console.error('[GET /api/executions/:id] Error:', err.message);
    return res.status(500).json({
      success: false,
      error: 'Internal server error while reading execution.',
    });
  }
});

module.exports = router;
