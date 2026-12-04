# WorkFlowOS — Step 3: Frontend Command Center

A modern, responsive React dashboard for reviewing discovered workflows, inspecting automation requirements, and approving workflows for future execution.

**100% Free & Local • React + Vite + Tailwind CSS v3**

---

## 1. Prerequisites

Before running the frontend:
* **Node.js**: v18 or higher (`node -v`)
* **Backend Running**: The WorkFlowOS Express backend must be running on `http://localhost:3000`.
* **Ollama (Optional for viewing, Required for AI discovery)**: Running locally on `http://localhost:11434`.

---

## 2. Windows Setup & Installation

Open a Windows PowerShell terminal in your project directory:

```powershell
# 1. Navigate to the frontend directory
cd frontend

# 2. Install dependencies (React, Vite, lucide-react)
npm install

# 3. Explicitly ensure Tailwind CSS Version 3 is installed (Do NOT use Tailwind v4)
npm install -D tailwindcss@3 postcss autoprefixer
```

---

## 3. Configuration

### `.env` File
The frontend uses relative API routing via the Vite proxy:
```ini
VITE_API_BASE_URL=/api
```

### Vite Proxy (`vite.config.js`)
All frontend requests starting with `/api` are automatically forwarded to `http://localhost:3000`:
```javascript
server: {
  port: 5173,
  proxy: {
    '/api': {
      target: 'http://localhost:3000',
      changeOrigin: true,
    },
  },
}
```
*You do NOT need to modify backend CORS settings.*

### Tailwind CSS v3 Configuration
Configured using standard Tailwind v3 in `tailwind.config.js`:
```javascript
/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: { extend: {} },
  plugins: [],
};
```
And `src/index.css` begins with standard v3 directives:
```css
@tailwind base;
@tailwind components;
@tailwind utilities;
```

---

## 4. Running the Development Server

You will need **TWO** terminal windows:

### Terminal 1: Backend
```powershell
cd C:\Users\ARPITH\OneDrive\Desktop\7th_gear_hack\backend
npm run dev
```
*Backend runs on `http://localhost:3000`.*

### Terminal 2: Frontend
```powershell
cd C:\Users\ARPITH\OneDrive\Desktop\7th_gear_hack\frontend
npm run dev
```
*Frontend runs on `http://localhost:5173`.*

---

## 5. Using the Command Center

1. **Open Dashboard**:
   Visit [http://localhost:5173](http://localhost:5173) in your browser.
2. **Inspect AI Status**:
   Look at the top-right header badge:
   * **Local AI Online**: Shows your active local model name (e.g. `qwen2.5:7b`).
   * **Local AI Offline**: Ollama is stopped or the model is not installed.
3. **Discover Workflow**:
   Click the **"Discover Workflow"** button in the header. The backend will take stored logs from `data/logs.json`, preprocess and redact secrets, query local Ollama, and dynamically render the newly discovered workflow.
4. **Inspect Workflow Flow**:
   Select any workflow from the list to see:
   * **Trigger Node**: Starting application and trigger event.
   * **Ordered Action Nodes**: Step-by-step visual execution flow with supporting evidence IDs.
   * **Automation Requirements**: What APIs/integrations will be required in Step 4.
   * **Inferred Data Flow**: How data moves between systems.
5. **Approve Workflow**:
   Click the **"Approve Workflow"** button. A confirmation modal will appear. Confirming will update the status to `approved`.

> ⚠️ **IMPORTANT — Step 3 Scope:**  
> **Approval does NOT execute the workflow.** It updates the database status to `approved` so the workflow is verified. Execution mechanisms belong strictly to Step 4.
