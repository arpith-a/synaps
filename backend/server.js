const express = require('express');
const cors = require('cors');
const path = require('path');

// Load environment variables from .env
require('dotenv').config({ path: path.join(__dirname, '.env') });

const logsRouter = require('./routes/logs');
const workflowsRouter = require('./routes/workflows');
const aiRouter = require('./routes/ai');
const executionsRouter = require('./routes/executions');
const integrationsRouter = require('./routes/integrations');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// ── Health Check ───────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Workflow Discovery API is running'
  });
});

// ── API Routes ─────────────────────────────────────────────────────────
app.use('/api/logs', logsRouter);
app.use('/api/ai', aiRouter);
app.post('/api/workflows/discover', (req, res, next) => {
  req.url = '/discover';
  aiRouter(req, res, next);
});
app.use('/api/executions', executionsRouter);
app.use('/api/integrations', integrationsRouter);
app.use('/api/workflows', workflowsRouter);

// ── 404 Handler ────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Route ${req.method} ${req.originalUrl} not found.`
  });
});

// ── Global Error Handler ───────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('[Server Error]', err.stack);
  res.status(500).json({
    success: false,
    error: 'Something went wrong on the server.'
  });
});

// ── Start Server ───────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n✅  WorkFlowOS API running at http://localhost:${PORT}`);
  console.log(`📋  Logs endpoint:      http://localhost:${PORT}/api/logs`);
  console.log(`⚙️   Workflows endpoint: http://localhost:${PORT}/api/workflows`);
  console.log(`🤖  AI endpoint:        http://localhost:${PORT}/api/ai/status`);
  console.log(`🔍  Discover endpoint:  http://localhost:${PORT}/api/ai/discover`);
  console.log(`🚀  Executions endpoint: http://localhost:${PORT}/api/executions`);
  console.log(`🔗  Integrations:       http://localhost:${PORT}/api/integrations/status\n`);
});
