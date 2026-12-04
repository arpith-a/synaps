/**
 * workflowValidator.js
 *
 * Validates workflow objects returned by Ollama before saving.
 * Returns { valid: true, workflow } or { valid: false, errors: [...] }.
 */

/**
 * Validate a workflow object parsed from LLM output.
 *
 * @param {Object} workflow - The parsed workflow object
 * @returns {{ valid: boolean, errors?: string[], workflow?: Object }}
 */
function validateWorkflow(workflow) {
  const errors = [];

  if (!workflow || typeof workflow !== 'object' || Array.isArray(workflow)) {
    return { valid: false, errors: ['Workflow must be a non-null object.'] };
  }

  // ── name ──────────────────────────────────────────────────────────────
  if (!workflow.name || typeof workflow.name !== 'string' || workflow.name.trim().length === 0) {
    errors.push('Field "name" must be a non-empty string.');
  }

  // ── description ───────────────────────────────────────────────────────
  if (workflow.description !== undefined && typeof workflow.description !== 'string') {
    errors.push('Field "description" must be a string if provided.');
  }

  // ── trigger ───────────────────────────────────────────────────────────
  if (!workflow.trigger || typeof workflow.trigger !== 'object' || Array.isArray(workflow.trigger)) {
    errors.push('Field "trigger" must be a non-null object.');
  }

  // ── actions ───────────────────────────────────────────────────────────
  if (!workflow.actions || !Array.isArray(workflow.actions) || workflow.actions.length === 0) {
    errors.push('Field "actions" must be a non-empty array.');
  } else {
    for (let i = 0; i < workflow.actions.length; i++) {
      const a = workflow.actions[i];
      if (!a || typeof a !== 'object') {
        errors.push(`actions[${i}] must be an object.`);
        continue;
      }
      if (a.order === undefined && a.order !== 0) {
        errors.push(`actions[${i}] is missing "order".`);
      }
      if (!a.application || typeof a.application !== 'string') {
        errors.push(`actions[${i}] is missing or has invalid "application".`);
      }
      if (!a.action || typeof a.action !== 'string') {
        errors.push(`actions[${i}] is missing or has invalid "action".`);
      }
    }
  }

  // ── applications (optional) ───────────────────────────────────────────
  if (workflow.applications !== undefined && !Array.isArray(workflow.applications)) {
    errors.push('Field "applications" must be an array if provided.');
  }

  // ── requiredIntegrations (optional) ───────────────────────────────────
  if (workflow.requiredIntegrations !== undefined && !Array.isArray(workflow.requiredIntegrations)) {
    errors.push('Field "requiredIntegrations" must be an array if provided.');
  }

  // ── confidence ────────────────────────────────────────────────────────
  if (workflow.confidence === undefined) {
    errors.push('Field "confidence" is required.');
  } else if (typeof workflow.confidence !== 'number') {
    errors.push('Field "confidence" must be a number.');
  } else if (workflow.confidence < 0 || workflow.confidence > 1) {
    errors.push('Field "confidence" must be between 0 and 1.');
  }

  // ── sourceEventIds ────────────────────────────────────────────────────
  if (!workflow.sourceEventIds || !Array.isArray(workflow.sourceEventIds)) {
    errors.push('Field "sourceEventIds" must be an array.');
  }

  // ── Result ────────────────────────────────────────────────────────────
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return { valid: true, workflow };
}

module.exports = { validateWorkflow };
