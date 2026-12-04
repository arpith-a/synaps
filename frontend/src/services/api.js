/**
 * Central API Service for WorkFlowOS Frontend
 *
 * All HTTP communication passes through this module using native fetch.
 * Uses relative API_BASE_URL from Vite proxy (defaults to '/api').
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

/**
 * Helper to execute fetch with JSON parsing and standardized error handling.
 */
async function apiRequest(endpoint, options = {}) {
  const url = `${API_BASE_URL}${endpoint}`;
  const defaultHeaders = {
    'Content-Type': 'application/json',
  };

  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        ...defaultHeaders,
        ...(options.headers || {}),
      },
    });

    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json().catch(() => null);
    } else {
      const text = await res.text().catch(() => '');
      data = { message: text };
    }

    if (!res.ok) {
      const errorMsg =
        (data && (data.error || data.message)) ||
        `Request failed with status ${res.status} (${res.statusText})`;
      const err = new Error(errorMsg);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  } catch (err) {
    if (err.name === 'TypeError' && err.message.includes('fetch')) {
      throw new Error(
        'Unable to connect to the backend server. Make sure the backend is running on http://localhost:3000.'
      );
    }
    throw err;
  }
}

/**
 * Fetch all discovered and saved workflows.
 * @returns {Promise<Array>} Array of workflow objects
 */
export async function getWorkflows() {
  const response = await apiRequest('/workflows', { method: 'GET' });
  // Backend returns: { success: true, count: N, data: [...] }
  return Array.isArray(response?.data) ? response.data : [];
}

/**
 * Fetch a single workflow by its ID.
 * @param {string} id
 * @returns {Promise<Object>} Workflow object
 */
export async function getWorkflow(id) {
  if (!id) throw new Error('Workflow ID is required.');
  const response = await apiRequest(`/workflows/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
  return response?.data || null;
}

/**
 * Approve a discovered workflow.
 * Marks status as "approved". Does NOT execute automation.
 * @param {string} id
 * @returns {Promise<Object>} Updated workflow object
 */
export async function approveWorkflow(id) {
  if (!id) throw new Error('Workflow ID is required.');
  const response = await apiRequest(
    `/workflows/${encodeURIComponent(id)}/approve`,
    {
      method: 'POST',
    }
  );
  return response?.data || null;
}

/**
 * Trigger AI workflow discovery.
 * Can discover from stored logs in logs.json or from an explicit events array.
 * @param {Object} options - { useStoredLogs: true, limit: 50, events?: [] }
 * @returns {Promise<Object>} Discovered workflow object
 */
export async function discoverWorkflow(options = { useStoredLogs: true }) {
  // Use /workflows/discover (aliased to /ai/discover on backend)
  const response = await apiRequest('/workflows/discover', {
    method: 'POST',
    body: JSON.stringify(options),
  });
  return response?.data || null;
}

/**
 * Fetch local AI (Ollama) status and configured model.
 * @returns {Promise<Object>} { success, ollama, model, availableModels, error }
 */
export async function getAIStatus() {
  try {
    const response = await apiRequest('/ai/status', { method: 'GET' });
    return response;
  } catch (err) {
    return {
      success: false,
      ollama: 'disconnected',
      error: err.message || 'Could not connect to backend to check AI status.',
    };
  }
}

/**
 * Get execution preview for a workflow (zero side effects).
 * @param {string} id Workflow ID
 * @returns {Promise<Object>} Preview data
 */
export async function getExecutionPreview(id) {
  if (!id) throw new Error('Workflow ID is required.');
  const response = await apiRequest(
    `/workflows/${encodeURIComponent(id)}/execution-preview`,
    { method: 'POST', body: JSON.stringify({}) }
  );
  return response?.data || null;
}

/**
 * Execute a workflow with provided inputs.
 * @param {string} id Workflow ID
 * @param {Object} inputs Step inputs keyed by step order
 * @returns {Promise<Object>} Execution result
 */
export async function executeWorkflow(id, inputs = {}) {
  if (!id) throw new Error('Workflow ID is required.');
  const response = await apiRequest(
    `/workflows/${encodeURIComponent(id)}/execute`,
    {
      method: 'POST',
      body: JSON.stringify({ confirm: true, inputs }),
    }
  );
  return response?.data || null;
}

/**
 * Get all execution history.
 * @returns {Promise<Array>} Array of execution objects
 */
export async function getExecutions() {
  const response = await apiRequest('/executions', { method: 'GET' });
  return Array.isArray(response?.data) ? response.data : [];
}

/**
 * Get a single execution by ID.
 * @param {string} id Execution ID
 * @returns {Promise<Object>} Execution object
 */
export async function getExecution(id) {
  if (!id) throw new Error('Execution ID is required.');
  const response = await apiRequest(`/executions/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
  return response?.data || null;
}

/**
 * Get execution history for a specific workflow.
 * @param {string} workflowId Workflow ID
 * @returns {Promise<Array>} Array of execution objects
 */
export async function getWorkflowExecutions(workflowId) {
  if (!workflowId) throw new Error('Workflow ID is required.');
  const response = await apiRequest(
    `/workflows/${encodeURIComponent(workflowId)}/executions`,
    { method: 'GET' }
  );
  return Array.isArray(response?.data) ? response.data : [];
}

/**
 * Fetch unified integration status for Gmail and Salesforce.
 * @returns {Promise<Object>} { success, data: { gmail, salesforce } }
 */
export async function getIntegrationsStatus() {
  const response = await apiRequest('/integrations/status', { method: 'GET' });
  return response?.data || { gmail: { configured: false, connected: false }, salesforce: { configured: false, connected: false } };
}

/**
 * Manually trigger Gmail synchronization.
 * @param {number} limit Number of messages to sync (max 50)
 * @returns {Promise<Object>} Sync summary report
 */
export async function syncGmail(limit = 20) {
  const response = await apiRequest('/integrations/gmail/sync', {
    method: 'POST',
    body: JSON.stringify({ limit })
  });
  return response?.data || null;
}

/**
 * Disconnect Gmail integration and delete stored tokens.
 * @returns {Promise<Object>}
 */
export async function disconnectGmail() {
  const response = await apiRequest('/integrations/gmail/disconnect', {
    method: 'POST'
  });
  return response;
}

/**
 * Manually trigger Salesforce CRM synchronization.
 * @param {number} limit Number of records per object (max 20)
 * @returns {Promise<Object>} Sync summary report
 */
export async function syncSalesforce(limit = 10) {
  const response = await apiRequest('/integrations/salesforce/sync', {
    method: 'POST',
    body: JSON.stringify({ limit })
  });
  return response?.data || null;
}

/**
 * Disconnect Salesforce integration and delete stored tokens.
 * @returns {Promise<Object>}
 */
export async function disconnectSalesforce() {
  const response = await apiRequest('/integrations/salesforce/disconnect', {
    method: 'POST'
  });
  return response;
}

/**
 * Fetch all stored activity log events.
 * @returns {Promise<Array>} Array of log events
 */
export async function getActivityLogs() {
  const response = await apiRequest('/logs', { method: 'GET' });
  return Array.isArray(response?.data) ? response.data : [];
}


