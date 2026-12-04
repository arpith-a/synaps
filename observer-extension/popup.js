document.addEventListener('DOMContentLoaded', async () => {
  const statusBadge = document.getElementById('statusBadge');
  const sessionIdText = document.getElementById('sessionIdText');
  const toggleBtn = document.getElementById('toggleBtn');
  const eventCountEl = document.getElementById('eventCount');
  const queueCountEl = document.getElementById('queueCount');
  const backendStatusEl = document.getElementById('backendStatus');
  const clearQueueBtn = document.getElementById('clearQueueBtn');

  // Load current state from storage
  function updateUI(state) {
    if (!state) return;
    const isRecording = !!state.isRecording;
    const sessionId = state.sessionId;
    const count = state.eventCount || 0;
    const queueCount = state.queueCount || 0;
    const isConnected = state.isBackendConnected !== false;

    // Badge logic
    if (!isRecording) {
      statusBadge.textContent = 'Stopped';
      statusBadge.className = 'badge stopped';
      sessionIdText.textContent = 'No active session';
      toggleBtn.textContent = 'Start Recording';
      toggleBtn.className = 'btn btn-primary';
    } else if (isConnected) {
      statusBadge.textContent = 'Recording';
      statusBadge.className = 'badge recording';
      sessionIdText.textContent = sessionId || 'Active';
      toggleBtn.textContent = 'Stop Recording';
      toggleBtn.className = 'btn btn-danger';
    } else {
      statusBadge.textContent = 'Offline Queueing';
      statusBadge.className = 'badge offline';
      sessionIdText.textContent = sessionId || 'Active (Queued)';
      toggleBtn.textContent = 'Stop Recording';
      toggleBtn.className = 'btn btn-danger';
    }

    // Numbers
    eventCountEl.textContent = count;
    queueCountEl.textContent = queueCount;
    if (queueCount > 0) {
      queueCountEl.className = 'stat-value has-queue';
      clearQueueBtn.style.display = 'block';
    } else {
      queueCountEl.className = 'stat-value';
      clearQueueBtn.style.display = 'none';
    }

    // Backend status
    if (isConnected) {
      backendStatusEl.textContent = 'Connected';
      backendStatusEl.className = 'stat-value status-online';
    } else {
      backendStatusEl.textContent = 'Offline (Retrying)';
      backendStatusEl.className = 'stat-value status-offline';
    }
  }

  // Get state from background worker
  chrome.runtime.sendMessage({ type: 'GET_STATE' }, (response) => {
    if (response) {
      updateUI(response);
    }
  });

  // Toggle button handler
  toggleBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'TOGGLE_RECORDING' }, (response) => {
      if (response) {
        updateUI(response);
      }
    });
  });

  // Clear queue button handler
  clearQueueBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'CLEAR_QUEUE' }, (response) => {
      if (response) {
        updateUI(response);
      }
    });
  });

  // Listen for background state updates
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'STATE_CHANGED') {
      updateUI(msg.state);
    }
  });
});
