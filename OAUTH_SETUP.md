# WorkFlowOS — OAuth 2.0 & Integration Setup Guide

This guide walks you through configuring **real, authorized integrations** for WorkFlowOS using official Google Cloud and Salesforce APIs.

---

## 🔐 Step 0: Generate Your Encryption Key (Required for Token Storage)

OAuth tokens for connected integrations are encrypted at rest using **AES-256-GCM**.
AES-256 requires **exactly 32 raw bytes** of key material. In WorkFlowOS, this key is stored in `backend/.env` as a **64-character hexadecimal string**.

### 1. Run this exact one-line command in Windows PowerShell:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 2. Copy the 64-character output.
Example output looks like:
`9f83b2a7d1e04c558b9933a1e2f77890cd1234567890abcdef1234567890abcd`

### 3. Add it to `backend/.env`:
Open `backend/.env` in your editor and add:
```env
TOKEN_ENCRYPTION_KEY=<your-64-character-hex-value-here>
```

> [!CAUTION]
> - **Never** commit `TOKEN_ENCRYPTION_KEY` to GitHub or version control.
> - **Never** paste this key into frontend code or chat windows.
> - The key is validated on backend startup: it must be **exactly 64 hexadecimal characters**.

---

## 📧 Step 1: Google Cloud Console Setup (Gmail Read-Only API)

The Gmail integration is **strictly read-only** (`gmail.readonly`). It allows WorkFlowOS to observe email headers, subjects, and attachment metadata to identify automated workflows. It cannot send, delete, or alter emails.

### 1. Create a Google Cloud Project
1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Click the project dropdown at the top and click **New Project**.
3. Name it `WorkFlowOS` and click **Create**.

### 2. Enable the Gmail API
1. In the search bar at the top, type `Gmail API`.
2. Click on **Gmail API** from Marketplace/APIs.
3. Click **Enable**.

### 3. Configure the OAuth Consent Screen
1. In the left navigation, go to **APIs & Services** > **OAuth consent screen** (or **Google Auth Platform**).
2. Choose **External** user type and click **Create**.
3. Fill in the required fields:
   - **App name:** `WorkFlowOS`
   - **User support email:** (select your email)
   - **Developer contact information:** (enter your email)
4. Click **Save and Continue**.
5. **Scopes Step:**
   - Click **Add or Remove Scopes**.
   - In the filter box, search for: `https://www.googleapis.com/auth/gmail.readonly`
   - Check the box next to `.../auth/gmail.readonly`.
   - Click **Update**, then **Save and Continue**.
6. **Test Users Step (Crucial):**
   - Click **Add Users**.
   - Enter your personal Google email address that you plan to log into during testing.
   - Click **Add**, then **Save and Continue**.

### 4. Create OAuth 2.0 Credentials
1. In the left navigation, go to **APIs & Services** > **Credentials**.
2. Click **+ Create Credentials** > **OAuth client ID**.
3. Select **Application type:** `Web application`.
4. **Name:** `WorkFlowOS Backend`.
5. ⚠️ **Pay Close Attention to the URLs:**
   - **Authorized JavaScript origins:** Leave empty (or enter `http://localhost:3000`).
   - **Authorized redirect URIs (EXACT match required):**
     Click **+ Add URI** and paste:
     ```
     http://localhost:3000/api/integrations/gmail/callback
     ```
     *(Make sure there is no trailing slash or spelling error).*
6. Click **Create**.
7. A dialog will show your **Client ID** and **Client Secret**.

### 5. Add Google Credentials to `backend/.env`
Append these lines to `backend/.env`:
```env
GOOGLE_CLIENT_ID=YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=YOUR_GOOGLE_CLIENT_SECRET
GOOGLE_REDIRECT_URI=http://localhost:3000/api/integrations/gmail/callback
```

---

## ☁️ Step 2: Salesforce Developer Org Setup (REST API Read-Only)

The Salesforce integration is **strictly read-only**. It reads recently updated records (e.g. Accounts, Opportunities) through safe SOQL queries to correlate CRM events with discovered workflows.

### 1. Obtain a Free Developer Edition Org
If you don't already have an API-enabled Salesforce org:
1. Sign up for a free developer account at [developer.salesforce.com/signup](https://developer.salesforce.com/signup).
2. Verify your email and set your password.

### 2. Create an App Registration
Depending on your Salesforce org version, use either **External Client App** (modern) or **Connected App**:

#### Method A: Using Connected App (Most common in Developer Orgs)
1. Log into your Salesforce Developer Org.
2. In the top-right, click the gear icon ⚙️ and select **Setup**.
3. In the Quick Find box on the left, type `App Manager` and click **App Manager**.
4. In the top-right of the table, click **New Connected App**.
5. Fill in the Basic Information:
   - **Connected App Name:** `WorkFlowOS`
   - **API Name:** `WorkFlowOS`
   - **Contact Email:** (your email)
6. Check the box: **Enable OAuth Settings**.
7. **Callback URL (EXACT match required):**
   ```
   http://localhost:3000/api/integrations/salesforce/callback
   ```
8. **Selected OAuth Scopes:**
   - Move `Manage user data via APIs (api)` to the Selected column.
   - Move `Perform requests at any time (refresh_token, offline_access)` to the Selected column.
9. **Uncheck** "Require Proof Key for Code Exchange (PKCE)" if prompted, or leave default.
10. Click **Save** (it may take 2–10 minutes for changes to take effect across Salesforce servers).
11. Click **Continue**. Under **API (Enable OAuth Settings)**, click **Manage Consumer Details** to reveal your **Consumer Key** (Client ID) and **Consumer Secret** (Client Secret).

### 3. Add Salesforce Credentials to `backend/.env`
Append these lines to `backend/.env`:
```env
SALESFORCE_CLIENT_ID=YOUR_SALESFORCE_CONSUMER_KEY
SALESFORCE_CLIENT_SECRET=YOUR_SALESFORCE_CONSUMER_SECRET
SALESFORCE_REDIRECT_URI=http://localhost:3000/api/integrations/salesforce/callback
SALESFORCE_LOGIN_URL=https://login.salesforce.com
```

---

## 🛠️ Troubleshooting Guide

### Issue 1: `redirect_uri_mismatch` (Google)
- **Checklist:**
  - In Google Cloud Console: Is the redirect URI set to `http://localhost:3000/api/integrations/gmail/callback` under **Authorized redirect URIs** (NOT Authorized JavaScript origins)?
  - In `backend/.env`: Does `GOOGLE_REDIRECT_URI` match character-for-character?
  - Port check: Are you running the backend on port 3000? (If on 3001, the URI must match the exact port).

### Issue 2: `Access blocked: WorkFlowOS has not completed the Google verification process`
- **Fix:** In Google Cloud Console under **OAuth consent screen**, make sure you added your Gmail address under **Test users**. While the app is in "Testing" mode, only designated test users can log in.

### Issue 3: `error=invalid_client` (Salesforce)
- **Fix:** Newly created Connected Apps in Salesforce can take 2–10 minutes to propagate across their identity clusters. Wait a few minutes and try again. Ensure `SALESFORCE_LOGIN_URL=https://login.salesforce.com` (or `https://test.salesforce.com` if using a sandbox).

### Issue 4: `TOKEN_ENCRYPTION_KEY must be exactly 64 hexadecimal characters`
- **Fix:** Run the one-line generator command above in Step 0. Make sure there are no spaces or quotes surrounding the 64-character key in `.env`.
