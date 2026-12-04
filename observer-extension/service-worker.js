const DEFAULT_BACKEND_URL = 'http://localhost:3000';
const MAX_QUEUE_SIZE = 500;
const BATCH_FLUSH_INTERVAL_MS = 3000;
const IMMEDIATE_FLUSH_THRESHOLD = 10;
const MAX_BACKOFF_MS = 10000;

// In-memory state and persistent event queue
let state = {
  isRecording: false,
  sessionId: null,
  backendUrl: DEFAULT_BACKEND_URL,
  eventCount: 0,
  isBackendConnected: true
};

let eventQueue = [];
let isFlushing = false;
let flushTimer = null;
let currentBackoffMs = 1000;

// Initialize state from storage
chrome.storage.local.get(
  ['isRecording', 'sessionId', 'backendUrl', 'eventCount', 'eventQueue', 'isBackendConnected'],
  (res) => {
    if (res.isRecording !== undefined) state.isRecording = res.isRecording;
    if (res.sessionId !== undefined) state.sessionId = res.sessionId;
    if (res.backendUrl) state.backendUrl = res.backendUrl;
    if (res.eventCount !== undefined) state.eventCount = res.eventCount;
    if (res.isBackendConnected !== undefined) state.isBackendConnected = res.isBackendConnected;
    if (Array.isArray(res.eventQueue)) eventQueue = res.eventQueue;

    scheduleNextFlush(BATCH_FLUSH_INTERVAL_MS);
  }
);

function saveState() {
  chrome.storage.local.set({
    ...state,
    eventQueue
  });
}

function broadcastState() {
  const payload = {
    ...state,
    queueCount: eventQueue.length
  };
  chrome.runtime.sendMessage({ type: 'STATE_CHANGED', state: payload }).catch(() => {
    // Popup might be closed, safe to ignore
  });
}

/**
 * Schedule next flush attempt.
 */
function scheduleNextFlush(delayMs) {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushQueue();
  }, delayMs);
}

/**
 * Enqueue an event. Enforces FIFO drop at MAX_QUEUE_SIZE.
 */
function enqueueEvent(eventData) {
  const fullEvent = {
    source: 'chrome_extension',
    eventKind: 'user_activity',
    sessionId: state.sessionId || undefined,
    timestamp: new Date().toISOString(),
    ...eventData
  };

  eventQueue.push(fullEvent);

  // Enforce FIFO limit
  if (eventQueue.length > MAX_QUEUE_SIZE) {
    const dropped = eventQueue.length - MAX_QUEUE_SIZE;
    eventQueue.splice(0, dropped);
    console.warn(`[WorkFlowOS Observer] Queue exceeded ${MAX_QUEUE_SIZE}. Dropped ${dropped} oldest events.`);
  }

  saveState();
  broadcastState();

  // If queue reaches immediate flush threshold, flush now
  if (eventQueue.length >= IMMEDIATE_FLUSH_THRESHOLD) {
    flushQueue();
  }
}

/**
 * Flush queued events to backend using POST /api/logs/batch.
 */
async function flushQueue() {
  if (isFlushing || eventQueue.length === 0) {
    scheduleNextFlush(BATCH_FLUSH_INTERVAL_MS);
    return;
  }

  isFlushing = true;
  // Send a batch up to 100 items (the backend's limit)
  const batchSize = Math.min(eventQueue.length, 100);
  const batchToSend = eventQueue.slice(0, batchSize);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(`${state.backendUrl}/api/logs/batch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ events: batchToSend }),
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      // Remove successfully delivered items from queue
      eventQueue.splice(0, batchSize);
      state.eventCount += (data.stored !== undefined ? data.stored : batchSize);
      state.isBackendConnected = true;
      currentBackoffMs = 1000; // Reset backoff

      saveState();
      broadcastState();
    } else {
      throw new Error(`HTTP ${res.status}`);
    }
  } catch (err) {
    // Backend is offline or request failed
    state.isBackendConnected = false;
    currentBackoffMs = Math.min(currentBackoffMs * 2, MAX_BACKOFF_MS);
    console.warn(`[WorkFlowOS Observer] Batch send failed (${err.message}). Retrying in ${currentBackoffMs / 1000}s...`);

    saveState();
    broadcastState();
  } finally {
    isFlushing = false;
    // Schedule next flush with backoff if disconnected, or normal interval if connected
    const nextInterval = state.isBackendConnected ? BATCH_FLUSH_INTERVAL_MS : currentBackoffMs;
    scheduleNextFlush(nextInterval);
  }
}

/**
 * Toggle recording state.
 */
async function toggleRecording() {
  if (state.isRecording) {
    // Enqueue observer_stopped event
    enqueueEvent({
      application: 'Chrome',
      eventType: 'observer_stopped',
      metadata: { sessionEnded: state.sessionId }
    });

    state.isRecording = false;
    state.sessionId = null;
    saveState();
    broadcastState();

    // Trigger an immediate flush to deliver stopped event
    flushQueue();
  } else {
    state.isRecording = true;
    state.sessionId = crypto.randomUUID();
    saveState();
    broadcastState();

    // Enqueue observer_started event
    enqueueEvent({
      application: 'Chrome',
      eventType: 'observer_started',
      metadata: { sessionStarted: state.sessionId }
    });

    // Trigger an immediate flush
    flushQueue();
  }
  return {
    ...state,
    queueCount: eventQueue.length
  };
}

// ── Message Listener ───────────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'GET_STATE') {
    sendResponse({
      ...state,
      queueCount: eventQueue.length
    });
    return true;
  }

  if (msg.type === 'TOGGLE_RECORDING') {
    toggleRecording().then((newState) => {
      sendResponse(newState);
    });
    return true;
  }

  if (msg.type === 'CLEAR_QUEUE') {
    eventQueue = [];
    saveState();
    broadcastState();
    sendResponse({
      ...state,
      queueCount: 0
    });
    return true;
  }

  if (msg.type === 'OBSERVER_EVENT') {
    if (!state.isRecording) {
      sendResponse({ status: 'ignored_not_recording' });
      return true;
    }

    enqueueEvent(msg.event);
    sendResponse({ status: 'enqueued' });
    return true;
  }
});

// ── Tab Listeners ──────────────────────────────────────────────────────
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  if (!state.isRecording) return;

  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    if (!tab || !tab.url || tab.url.startsWith('chrome://')) return;

    enqueueEvent({
      application: 'Chrome',
      eventType: 'tab_activated',
      pageTitle: tab.title || '',
      url: tab.url,
      metadata: { tabId: tab.id }
    });
  } catch (err) {
    // Ignore protected tab errors
  }
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!state.isRecording) return;
  if (changeInfo.status !== 'complete' || !tab.url || tab.url.startsWith('chrome://')) return;

  enqueueEvent({
    application: 'Chrome',
    eventType: 'page_navigated',
    pageTitle: tab.title || '',
    url: tab.url,
    metadata: { tabId }
  });
});
