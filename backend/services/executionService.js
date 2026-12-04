const crypto = require('crypto');
const path = require('path');
const JsonDatabase = require('../utils/jsonDatabase');
const { resolveAction, checkExecutorConfig } = require('../executors/executorRegistry');
const { normalizeIdentifier, validateInputSafety } = require('../utils/executionValidator');

const executionsDb = new JsonDatabase(path.join(__dirname, '..', 'data', 'executions.json'));
const workflowsDb = new JsonDatabase(path.join(__dirname, '..', 'data', 'workflows.json'));

// In-memory set of currently running workflow IDs (single-process protection)
const runningWorkflowIds = new Set();

/**
 * Build an execution preview (zero side effects).
 */
async function buildPreview(workflowId) {
  const workflow = await workflowsDb.findOne((w) => w.id === workflowId);

  if (!workflow) {
    return { error: 'Workflow not found', status: 404 };
  }

  if ((workflow.status || '').toLowerCase() !== 'approved') {
    return {
      error: 'Workflow must be approved before execution',
      status: 409,
    };
  }

  const actions = Array.isArray(workflow.actions) ? [...workflow.actions] : [];
  actions.sort((a, b) => {
    const ordA = a?.order !== undefined ? a.order : 0;
    const ordB = b?.order !== undefined ? b.order : 0;
    return ordA - ordB;
  });

  const steps = [];
  let allSupported = true;
  let hasConfigIssue = false;

  for (const action of actions) {
    const resolved = resolveAction(action.application, action.action);
    const configCheck = resolved.supported
      ? checkExecutorConfig(resolved.executorKey)
      : { available: false, reason: 'Unsupported action' };

    if (!resolved.supported) allSupported = false;
    if (resolved.supported && !configCheck.available) hasConfigIssue = true;

    steps.push({
      order: action.order,
      application: action.application || 'Unknown',
      action: action.action || 'Unknown',
      description: action.description || '',
      supported: resolved.supported,
      executor: resolved.canonicalApp || null,
      executorKey: resolved.executorKey,
      requiredInputs: resolved.requiredInputs,
      configAvailable: configCheck.available,
      configNote: configCheck.reason || null,
    });
  }

  return {
    data: {
      workflowId: workflow.id,
      workflowName: workflow.name,
      executable: allSupported && !hasConfigIssue,
      allSupported,
      hasConfigIssue,
      steps,
    },
    status: 200,
  };
}

/**
 * Execute an approved workflow with validated inputs.
 */
async function executeWorkflow(workflowId, inputs, confirm) {
  // 1. Require explicit confirmation
  if (confirm !== true) {
    return {
      error: 'Explicit execution confirmation is required. Set "confirm": true.',
      status: 400,
    };
  }

  // 2. Concurrent execution guard
  if (runningWorkflowIds.has(workflowId)) {
    return {
      error: 'An execution is already running for this workflow',
      status: 409,
    };
  }

  // 3. Find and validate workflow
  const workflow = await workflowsDb.findOne((w) => w.id === workflowId);
  if (!workflow) {
    return { error: 'Workflow not found', status: 404 };
  }

  if ((workflow.status || '').toLowerCase() !== 'approved') {
    return {
      error: 'Workflow must be approved before execution',
      status: 409,
    };
  }

  // 4. Sort actions
  const actions = Array.isArray(workflow.actions) ? [...workflow.actions] : [];
  actions.sort((a, b) => {
    const ordA = a?.order !== undefined ? a.order : 0;
    const ordB = b?.order !== undefined ? b.order : 0;
    return ordA - ordB;
  });

  // 5. Pre-validate ALL steps before any side effects
  const resolvedSteps = [];
  const allErrors = [];

  for (const action of actions) {
    const orderKey = String(action.order);
    const resolved = resolveAction(action.application, action.action);

    if (!resolved.supported) {
      allErrors.push(`Step ${action.order}: "${action.application}:${action.action}" is not a supported executor action`);
      continue;
    }

    const configCheck = checkExecutorConfig(resolved.executorKey);
    if (!configCheck.available) {
      allErrors.push(`Step ${action.order}: Executor "${resolved.executorKey}" configuration unavailable — ${configCheck.reason || 'not configured'}`);
      continue;
    }

    // Get input for this step
    const stepInput = inputs && inputs[orderKey] ? inputs[orderKey] : null;

    // Check for forbidden input fields
    const safetyErrors = validateInputSafety(stepInput);
    if (safetyErrors.length > 0) {
      allErrors.push(`Step ${action.order}: ${safetyErrors.join('; ')}`);
      continue;
    }

    // Validate with executor's own validator
    const executor = resolved.executor;
    if (typeof executor.validate === 'function') {
      const validationErrors = executor.validate(stepInput);
      if (validationErrors.length > 0) {
        allErrors.push(`Step ${action.order}: ${validationErrors.join('; ')}`);
        continue;
      }
    }

    resolvedSteps.push({
      order: action.order,
      application: action.application,
      action: action.action,
      executor: resolved.canonicalApp,
      executorKey: resolved.executorKey,
      executorModule: executor,
      input: stepInput,
    });
  }

  if (allErrors.length > 0) {
    return {
      error: 'Execution blocked due to validation failures',
      details: allErrors,
      status: 400,
    };
  }

  if (resolvedSteps.length === 0) {
    return {
      error: 'Workflow contains no executable steps',
      status: 400,
    };
  }

  // 6. Create execution record
  const executionId = crypto.randomUUID();
  const execution = {
    id: executionId,
    workflowId: workflow.id,
    workflowName: workflow.name || 'Untitled',
    status: 'running',
    startedAt: new Date().toISOString(),
    completedAt: null,
    steps: [],
  };

  // 7. Mark as running
  runningWorkflowIds.add(workflowId);

  try {
    console.log(`[Execution] Started: ${executionId} for workflow "${workflow.name}"`);

    // 8. Execute steps sequentially
    for (const step of resolvedSteps) {
      const stepRecord = {
        order: step.order,
        application: step.application,
        action: step.action,
        executor: step.executor,
        status: 'running',
        startedAt: new Date().toISOString(),
        completedAt: null,
        result: null,
        error: null,
      };

      console.log(`[Execution] Step ${step.order}: ${step.executorKey}`);

      try {
        const result = await step.executorModule.execute(step.input);

        if (result.success) {
          stepRecord.status = 'completed';
          stepRecord.result = { summary: result.summary || 'Completed' };
          if (result.updatedFields) {
            stepRecord.result.updatedFields = result.updatedFields;
          }
        } else {
          stepRecord.status = 'failed';
          stepRecord.error = result.error || 'Action failed';
          if (result.configurationMissing) {
            stepRecord.error = result.error;
          }
        }
      } catch (err) {
        stepRecord.status = 'failed';
        stepRecord.error = `Unexpected error: ${err.message}`;
        console.error(`[Execution] Step ${step.order} threw:`, err.message);
      }

      stepRecord.completedAt = new Date().toISOString();
      execution.steps.push(stepRecord);

      // Stop on failure
      if (stepRecord.status === 'failed') {
        console.log(`[Execution] Stopped at step ${step.order}: ${stepRecord.error}`);
        break;
      }
    }

    // 9. Determine final status
    const hasFailure = execution.steps.some((s) => s.status === 'failed');
    execution.status = hasFailure ? 'failed' : 'completed';
    execution.completedAt = new Date().toISOString();

    // 10. Persist execution record
    await executionsDb.add(execution);

    console.log(`[Execution] Finished: ${executionId} — ${execution.status}`);

    return {
      data: execution,
      status: 201,
    };
  } finally {
    // Always release the lock
    runningWorkflowIds.delete(workflowId);
  }
}

/**
 * Get all executions.
 */
async function getAllExecutions() {
  return executionsDb.read();
}

/**
 * Get a single execution by ID.
 */
async function getExecutionById(executionId) {
  return executionsDb.findOne((e) => e.id === executionId);
}

/**
 * Get all executions for a specific workflow.
 */
async function getWorkflowExecutions(workflowId) {
  const all = await executionsDb.read();
  return all.filter((e) => e.workflowId === workflowId);
}

module.exports = {
  buildPreview,
  executeWorkflow,
  getAllExecutions,
  getExecutionById,
  getWorkflowExecutions,
};
