# WorkFlowOS — API + Local AI Workflow Discovery

A workflow-discovery and automation API backed by local JSON files and **Ollama** for AI-powered workflow inference.  
**No external databases, no cloud AI APIs, no paid services — 100 % local.**

---

## Prerequisites

| Tool    | Check command       | Install from                     |
| ------- | ------------------- | -------------------------------- |
| Node.js | `node -v` (≥ 18)   | https://nodejs.org               |
| npm     | `npm -v`            | Bundled with Node.js             |
| Ollama  | `ollama --version`  | https://ollama.ai                |

---

## Step 1 — Install & Start the Backend

```powershell
# Navigate into the backend folder
cd backend

# Install dependencies
npm install

# Start the dev server (auto-restarts on file changes)
npm run dev
```

You should see:

```
✅  WorkFlowOS API running at http://localhost:3000
📋  Logs endpoint:      http://localhost:3000/api/logs
⚙️   Workflows endpoint: http://localhost:3000/api/workflows
🤖  AI endpoint:        http://localhost:3000/api/ai/status
🔍  Discover endpoint:  http://localhost:3000/api/ai/discover
```

---

## Step 2 — Set Up Ollama (Local AI)

### 2a. Install Ollama

Download and install from [https://ollama.ai](https://ollama.ai).

Verify installation:

```powershell
ollama --version
```

### 2b. Pull the Recommended Model

```powershell
ollama pull qwen2.5:7b
```

This downloads ~4.7 GB. Wait for it to finish.

Verify with:

```powershell
ollama list
```

You should see `qwen2.5:7b` in the list.

### 2c. (Optional) Test the Model Manually

```powershell
ollama run qwen2.5:7b "Say hello in JSON format"
```

### 2d. Make Sure Ollama Is Running

Ollama usually starts automatically after install. If not:

```powershell
ollama serve
```

### 2e. Configure .env

The `.env` file should contain:

```
PORT=3000
NODE_ENV=development
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5:7b
```

To change the model later, just edit `OLLAMA_MODEL` in `.env`.

### 2f. Test the Ollama Connection

```powershell
node test-ollama.js
```

Successful output looks like:

```
╔══════════════════════════════════════════════╗
║        Ollama Connection Test                ║
╚══════════════════════════════════════════════╝

  Ollama URL:       http://localhost:11434
  Configured model: qwen2.5:7b

Step 1: Checking Ollama connection...
  ✓ Ollama connection: OK
  ✓ Installed models: qwen2.5:7b

Step 2: Checking configured model...
  ✓ Model available: YES (qwen2.5:7b)

Step 3: Testing JSON generation...
  ✓ Ollama response received
  ✓ JSON generation: OK

╔══════════════════════════════════════════════╗
║  ✅ All tests passed!                        ║
╚══════════════════════════════════════════════╝
```

---

## API Endpoints

### Step 1 Endpoints (unchanged)

| Method | Path                            | Description              |
| ------ | ------------------------------- | ------------------------ |
| GET    | `/`                             | Health check             |
| POST   | `/api/logs`                     | Create activity log      |
| GET    | `/api/logs`                     | List all logs            |
| DELETE | `/api/logs`                     | Clear all logs           |
| POST   | `/api/workflows`                | Create workflow manually |
| GET    | `/api/workflows`                | List all workflows       |
| GET    | `/api/workflows/:id`            | Get workflow by ID       |
| POST   | `/api/workflows/:id/approve`    | Approve a workflow       |

### Step 2 Endpoints (new)

| Method | Path                            | Description                       |
| ------ | ------------------------------- | --------------------------------- |
| GET    | `/api/ai/status`                | Check Ollama connection & model   |
| POST   | `/api/ai/discover`              | Discover workflow from events     |

---

## Test Commands (PowerShell — copy-paste ready)

> Run each command in a **separate** PowerShell window while the server is running.

### 1. Health Check

```powershell
Invoke-RestMethod -Uri http://localhost:3000
```

### 2. Check Ollama Status

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/ai/status
```

---

### 3. Create a Log

```powershell
$body = @{
    application = "Gmail"
    eventType   = "app_open"
    pageTitle   = "Gmail - Inbox"
    url         = "https://mail.google.com"
    metadata    = @{ browser = "Chrome" }
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/logs -ContentType "application/json" -Body $body
```

### 4. List All Logs

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/logs
```

### 5. Delete All Logs

```powershell
Invoke-RestMethod -Method Delete -Uri http://localhost:3000/api/logs
```

---

### 6. Create a Workflow (manual)

```powershell
$body = @{
    name        = "Email-to-CRM Upload"
    description = "When a new email attachment arrives, upload it to MockCRM"
    trigger     = @{
        application = "Gmail"
        event       = "email_open"
    }
    actions     = @(
        @{ order = 1; application = "Chrome";  action = "download_attachment" }
        @{ order = 2; application = "MockCRM"; action = "upload_document" }
    )
    requiredIntegrations = @("Gmail", "MockCRM")
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/workflows -ContentType "application/json" -Body $body
```

### 7. List All Workflows

```powershell
Invoke-RestMethod -Uri http://localhost:3000/api/workflows
```

### 8. Get Workflow by ID

```powershell
# Replace <WORKFLOW_ID> with an actual id from step 7
Invoke-RestMethod -Uri http://localhost:3000/api/workflows/<WORKFLOW_ID>
```

### 9. Approve a Workflow

```powershell
# Replace <WORKFLOW_ID> with an actual id
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/workflows/<WORKFLOW_ID>/approve
```

---

### 10. Discover a Workflow (with provided events)

```powershell
$events = Get-Content -Raw -Path .\test-data\workflow-a.json
$body = @{ events = ($events | ConvertFrom-Json) } | ConvertTo-Json -Depth 10
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/ai/discover -ContentType "application/json" -Body $body
```

### 11. Discover a Workflow (from stored logs)

First load sample events into logs.json:

```powershell
$samples = Get-Content -Raw -Path .\test-data\workflow-b.json | ConvertFrom-Json
foreach ($item in $samples) {
    $json = $item | ConvertTo-Json -Depth 10
    Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/logs -ContentType "application/json" -Body $json
}
Write-Host "Loaded $($samples.Count) sample logs."
```

Then discover from stored logs:

```powershell
$body = @{ useStoredLogs = $true } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/ai/discover -ContentType "application/json" -Body $body
```

### 12. Discover with Event Limit

```powershell
$body = @{ useStoredLogs = $true; limit = 3 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/ai/discover -ContentType "application/json" -Body $body
```

---

## Project Structure

```
backend/
├── server.js                         # Express entry point
├── package.json
├── .env                              # PORT, OLLAMA_BASE_URL, OLLAMA_MODEL
├── .gitignore
├── test-ollama.js                    # Standalone Ollama test script
│
├── routes/
│   ├── logs.js                       # /api/logs routes (Step 1)
│   ├── workflows.js                  # /api/workflows routes (Step 1)
│   └── ai.js                         # /api/ai/status & /api/ai/discover (Step 2)
│
├── services/
│   └── ollamaService.js              # Ollama communication service
│
├── prompts/
│   └── workflowDiscoveryPrompt.js    # LLM prompt builder (provenance aware)
│
├── utils/
│   ├── jsonDatabase.js               # Local JSON DB utility (Step 1)
│   ├── eventPreprocessor.js          # Secret redaction, truncation, depth limits (Step 2)
│   ├── workflowValidator.js          # Workflow schema validation (Step 2)
│   ├── executionValidator.js         # Input safety & prototype-pollution guard (Step 4)
│   ├── logValidator.js               # Event schema, bounds & secret removal (Step 5)
│   └── encryption.js                 # AES-256-GCM token encryption utility (Step 5)
│
├── executors/                        # Step 4 Controlled Executors
│   ├── executorRegistry.js           # Action allowlist & deterministic aliases
│   ├── mockCrmExecutor.js            # Mock CRM update_record executor
│   └── slackWebhookExecutor.js       # Safe backend-only Slack webhook executor
│
├── integrations/                     # Step 5 Real Authorized Data Sources
│   ├── tokenStore.js                 # Encrypted token store manager
│   ├── gmail/                        # Gmail OAuth & Read-Only API
│   │   ├── gmailAuth.js              # OAuth 2.0 flow & state validation
│   │   ├── gmailClient.js            # Auto-refresh & bounded fetch
│   │   └── gmailNormalizer.js        # MIME decoding & event normalizer
│   └── salesforce/                   # Salesforce OAuth & Read-Only REST API
│       ├── salesforceAuth.js         # Web Server OAuth & identity check
│       ├── salesforceClient.js       # Allowlisted SOQL & auto-refresh
│       └── salesforceNormalizer.js   # CRM record normalizer
│
├── data/
│   ├── logs.json                     # Authorized activity & observer logs
│   ├── workflows.json                # Discovered & approved workflows
│   ├── executions.json               # Step 4 execution run history
│   ├── mock-crm.json                 # Step 4 local CRM demo database
│   └── integration-tokens.json       # Step 5 encrypted tokens (gitignored)
│
├── test-data/
│   ├── workflow-a.json               # Test: Invoice email → CRM upload
│   └── workflow-b.json               # Test: CRM update → Slack → Calendar
│
└── sample-data.json                  # Step 1 sample data (5 events)
```

---

## Step 4 & Step 5 Endpoints

### Step 4 — Controlled Automation Executor

| Method | Path                                   | Description                                             |
| ------ | -------------------------------------- | ------------------------------------------------------- |
| GET    | `/api/executions/capabilities`         | List registered executors, actions, and config status   |
| GET    | `/api/executions`                      | List all past workflow execution runs                   |
| GET    | `/api/executions/:id`                  | Get details of a single execution run                   |
| POST   | `/api/workflows/:id/execution-preview` | Safe dry-run preview of workflow execution steps        |
| POST   | `/api/workflows/:id/execute`           | Execute approved workflow with sequential step logging  |
| GET    | `/api/workflows/:id/executions`        | Get execution history for a specific workflow           |

### Step 5 — Real Observer & Authorized Integrations

| Method | Path                                   | Description                                             |
| ------ | -------------------------------------- | ------------------------------------------------------- |
| POST   | `/api/logs/batch`                      | Ingest batch of browser observer events (max 100)       |
| GET    | `/api/integrations/status`             | Unified status of Gmail and Salesforce integrations     |
| GET    | `/api/integrations/gmail/status`       | Check Gmail OAuth configuration and connection state    |
| GET    | `/api/integrations/gmail/connect`      | Start Google OAuth consent flow (`gmail.readonly`)      |
| GET    | `/api/integrations/gmail/callback`     | Google OAuth callback (exchanges code & encrypts token) |
| POST   | `/api/integrations/gmail/sync`         | Bounded read-only email sync (max 50 messages)          |
| POST   | `/api/integrations/gmail/disconnect`   | Disconnect Gmail and purge encrypted tokens             |
| GET    | `/api/integrations/salesforce/status`  | Check Salesforce OAuth configuration and status         |
| GET    | `/api/integrations/salesforce/connect` | Start Salesforce OAuth flow                             |
| GET    | `/api/integrations/salesforce/callback`| Salesforce OAuth callback                               |
| POST   | `/api/integrations/salesforce/sync`    | Bounded read-only CRM query (max 20 records per object) |
| POST   | `/api/integrations/salesforce/disconnect`| Disconnect Salesforce and purge tokens               |

---

## 🔐 OAuth & Token Encryption Setup

See [`OAUTH_SETUP.md`](../OAUTH_SETUP.md) for full step-by-step instructions.

### Quick Encryption Key Setup:
Run this command in Windows PowerShell:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Copy the 64-character hexadecimal output and add to `backend/.env`:
```env
TOKEN_ENCRYPTION_KEY=<your-64-character-hex-value>
```

---

## 🌐 Chrome Observer Extension

Located in `observer-extension/`:
1. Open `chrome://extensions` in Google Chrome.
2. Toggle on **Developer mode**.
3. Click **Load unpacked** and select `c:\Users\ARPITH\OneDrive\Desktop\7th_gear_hack\observer-extension`.
4. Open the popup, click **Start Recording**, and browse your workflow!

