const { normalizeIdentifier } = require('../utils/executionValidator');
const mockCrmExecutor = require('./mockCrmExecutor');
const slackWebhookExecutor = require('./slackWebhookExecutor');

/**
 * Explicit application alias map.
 * Maps normalised application names to canonical executor keys.
 * This is a DEMO SAFETY NET for common LLM naming variations only.
 */
const APPLICATION_ALIASES = {
  'mock_crm': 'mock_crm',
  'mockcrm': 'mock_crm',
  'mock crm': 'mock_crm',
  'crm': 'mock_crm',

  'slack': 'slack',
};

/**
 * Fixed allowlist of supported executor actions.
 * key = "executor:action"
 * value = executor module
 */
const EXECUTOR_ACTIONS = {
  'mock_crm:update_record': mockCrmExecutor,
  'slack:send_message': slackWebhookExecutor,
};

/**
 * Required input fields for each supported action.
 */
const REQUIRED_INPUTS = {
  'mock_crm:update_record': ['recordId', 'fields'],
  'slack:send_message': ['message'],
};

/**
 * Resolve an application name to a canonical executor key.
 * Returns the canonical key or null if unrecognised.
 */
function resolveApplication(rawAppName) {
  const normalised = normalizeIdentifier(rawAppName);
  return APPLICATION_ALIASES[normalised] || null;
}

/**
 * Resolve a full executor action key from application + action strings.
 * Returns { executorKey, executor, supported, requiredInputs } or unsupported.
 */
function resolveAction(rawAppName, rawAction) {
  const appKey = resolveApplication(rawAppName);
  if (!appKey) {
    return { executorKey: null, executor: null, supported: false, requiredInputs: [] };
  }
  const actionKey = normalizeIdentifier(rawAction);
  const fullKey = `${appKey}:${actionKey}`;
  const executor = EXECUTOR_ACTIONS[fullKey] || null;
  const requiredInputs = REQUIRED_INPUTS[fullKey] || [];
  return {
    executorKey: fullKey,
    executor,
    supported: !!executor,
    requiredInputs,
    canonicalApp: appKey,
  };
}

/**
 * Check whether a specific executor's configuration is available.
 */
function checkExecutorConfig(executorKey) {
  const executor = EXECUTOR_ACTIONS[executorKey];
  if (!executor) return { available: false, reason: 'Unsupported action' };
  if (typeof executor.checkConfig === 'function') {
    return executor.checkConfig();
  }
  return { available: true };
}

/**
 * Get safe capability information (never exposes secrets).
 */
function getCapabilities() {
  const capabilities = {};
  const mockCfg = mockCrmExecutor.checkConfig ? mockCrmExecutor.checkConfig() : { available: true };
  capabilities.mock_crm = { available: mockCfg.available };

  const slackCfg = slackWebhookExecutor.checkConfig ? slackWebhookExecutor.checkConfig() : { available: false };
  capabilities.slack = { available: slackCfg.available };

  return capabilities;
}

module.exports = {
  resolveApplication,
  resolveAction,
  checkExecutorConfig,
  getCapabilities,
  APPLICATION_ALIASES,
  EXECUTOR_ACTIONS,
};
