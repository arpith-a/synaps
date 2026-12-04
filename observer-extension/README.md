# WorkFlowOS — Browser Observer Extension (Manifest V3)

A lightweight, privacy-first Chrome Extension that captures high-level user activity (page navigation and semantic button/link clicks) to discover workflows locally.

---

## 🛡️ Privacy Guarantees (No Keylogger)

- **Strictly Passive:** Only records when you explicitly click **Start Recording**.
- **No Password Capture:** Password fields, emails, phone numbers, and textareas are never read. Their values are completely excluded.
- **No Keylogger:** Global keystrokes are never tracked or logged.
- **No Screenshots:** No screen capture or OCR is performed.
- **Session Scoped:** Every recording session generates a unique `sessionId`. Stopping recording immediately terminates the session.

---

## 📦 How to Load in Google Chrome

1. Open **Google Chrome**.
2. In the address bar, navigate to:
   ```
   chrome://extensions
   ```
3. Toggle on **Developer mode** in the top-right corner.
4. Click the **Load unpacked** button in the top-left.
5. In the file picker, select the `observer-extension` folder:
   ```
   c:\Users\ARPITH\OneDrive\Desktop\7th_gear_hack\observer-extension
   ```
6. The **WorkFlowOS Observer** extension icon will now appear in your toolbar. Pin it for easy access.

---

## 🚀 How to Use

1. Ensure the WorkFlowOS backend is running (`node server.js` on `http://localhost:3000`).
2. Click the **WorkFlowOS Observer** extension icon in your Chrome toolbar.
3. Click **Start Recording**. The status badge turns green (`RECORDING`), and a unique `Session ID` is displayed.
4. Browse your workflow (e.g. Gmail inbox, Salesforce tabs, or local web apps).
5. As you click buttons and navigate tabs, events are sent in real-time to `http://localhost:3000/api/logs`.
6. Click **Stop Recording** when finished.

---

## 📋 Manifest V3 Permissions Explained

| Permission | Reason |
| ---------- | ------ |
| `storage` | Stores recording state (`isRecording`), session ID, and event counts locally. |
| `tabs` | Detects tab activation (`tab_activated`) and URL changes (`page_navigated`) when recording is active. |
| `activeTab` | Grants temporary access to active tab metadata for title extraction upon user interaction. |
| `host_permissions` | Restricted strictly to the local backend (`http://localhost:3000/*`), Gmail (`https://mail.google.com/*`), and Salesforce (`https://*.salesforce.com/*`). |
