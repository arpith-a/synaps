import React, { useState } from 'react';
import {
  Globe,
  Mail,
  Cloud,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Zap,
  Info,
  LogOut
} from 'lucide-react';
import { syncGmail, disconnectGmail, syncSalesforce, disconnectSalesforce } from '../services/api';

export default function DataSourcesPanel({
  integrations,
  onRefreshStatus,
  onNotify,
  onEventsUpdated
}) {
  const [isSyncingGmail, setIsSyncingGmail] = useState(false);
  const [isSyncingSalesforce, setIsSyncingSalesforce] = useState(false);
  const [gmailSummary, setGmailSummary] = useState(null);
  const [salesforceSummary, setSalesforceSummary] = useState(null);

  const gmail = integrations?.gmail || { configured: false, connected: false };
  const salesforce = integrations?.salesforce || { configured: false, connected: false };

  // ── Gmail Handlers ───────────────────────────────────────────────────
  const handleConnectGmail = () => {
    // Redirect to backend connect endpoint
    window.location.href = 'http://localhost:3000/api/integrations/gmail/connect';
  };

  const handleSyncGmail = async () => {
    if (isSyncingGmail) return;
    setIsSyncingGmail(true);
    setGmailSummary(null);

    try {
      const summary = await syncGmail(20);
      setGmailSummary(summary);
      onNotify('success', `Gmail sync complete: ${summary.stored} new messages imported (${summary.duplicatesSkipped} duplicates skipped).`);
      if (onEventsUpdated) onEventsUpdated();
    } catch (err) {
      onNotify('error', `Gmail sync failed: ${err.message}`);
    } finally {
      setIsSyncingGmail(false);
    }
  };

  const handleDisconnectGmail = async () => {
    if (!window.confirm('Disconnect Gmail? Encrypted tokens will be deleted. Previously imported activity logs will remain.')) {
      return;
    }
    try {
      await disconnectGmail();
      onNotify('info', 'Gmail integration disconnected and tokens deleted.');
      onRefreshStatus();
    } catch (err) {
      onNotify('error', `Failed to disconnect Gmail: ${err.message}`);
    }
  };

  // ── Salesforce Handlers ──────────────────────────────────────────────
  const handleConnectSalesforce = () => {
    window.location.href = 'http://localhost:3000/api/integrations/salesforce/connect';
  };

  const handleSyncSalesforce = async () => {
    if (isSyncingSalesforce) return;
    setIsSyncingSalesforce(true);
    setSalesforceSummary(null);

    try {
      const summary = await syncSalesforce(10);
      setSalesforceSummary(summary);
      onNotify('success', `Salesforce sync complete: ${summary.stored} CRM records imported (${summary.duplicatesSkipped} duplicates skipped).`);
      if (onEventsUpdated) onEventsUpdated();
    } catch (err) {
      onNotify('error', `Salesforce sync failed: ${err.message}`);
    } finally {
      setIsSyncingSalesforce(false);
    }
  };

  const handleDisconnectSalesforce = async () => {
    if (!window.confirm('Disconnect Salesforce? Encrypted tokens will be deleted. Previously imported activity logs will remain.')) {
      return;
    }
    try {
      await disconnectSalesforce();
      onNotify('info', 'Salesforce integration disconnected and tokens deleted.');
      onRefreshStatus();
    } catch (err) {
      onNotify('error', `Failed to disconnect Salesforce: ${err.message}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-2">
          <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Authorized Data Sources</h2>
            <p className="text-xs text-slate-400">
              WorkFlowOS ingests real activity from Chrome and official APIs. No fake events or mock credentials are used in live mode.
            </p>
          </div>
        </div>
      </div>

      {/* Grid of Data Sources */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* 1. Chrome Observer Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 flex flex-col justify-between hover:border-slate-700 transition-all">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                <Globe className="w-5 h-5" />
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Manifest V3
              </span>
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">Browser Observer</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Captures high-level browser navigation and semantic button clicks while recording is enabled.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center justify-between">
                <span>Extension Folder:</span>
                <code className="text-slate-300 font-mono text-[10px]">observer-extension/</code>
              </div>
              <div className="flex items-center justify-between">
                <span>Privacy:</span>
                <span className="text-emerald-400 font-medium">No Keylogger / No Passwords</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Session Scope:</span>
                <span className="text-slate-300">Generated UUID</span>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              Passive Capture
            </span>
            <span className="text-slate-500 font-mono text-[10px]">chrome://extensions</span>
          </div>
        </div>

        {/* 2. Gmail Integration Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 flex flex-col justify-between hover:border-slate-700 transition-all">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20">
                <Mail className="w-5 h-5" />
              </div>
              {gmail.connected ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Connected
                </span>
              ) : gmail.configured ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Ready to Connect
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-slate-800 text-slate-400 border border-slate-700">
                  Unconfigured
                </span>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">Gmail Integration</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Reads email headers, sender, and attachment metadata using official Google OAuth 2.0.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center justify-between">
                <span>Scope:</span>
                <span className="text-cyan-400 font-mono text-[10px]">gmail.readonly</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Account:</span>
                <span className="text-slate-300 font-mono text-[10px] truncate max-w-[140px]">
                  {gmail.account || 'Not connected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Encryption:</span>
                <span className="text-emerald-400 font-medium">AES-256-GCM</span>
              </div>
            </div>

            {/* Sync Summary Alert */}
            {gmailSummary && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 space-y-0.5">
                <div className="font-semibold">Sync Successful</div>
                <div className="text-[10px] text-slate-400">
                  {gmailSummary.stored} new stored, {gmailSummary.duplicatesSkipped} duplicates skipped.
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-2">
            {!gmail.connected ? (
              <button
                type="button"
                onClick={handleConnectGmail}
                disabled={!gmail.configured}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed shadow transition-all active:scale-95"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Connect Gmail
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncGmail}
                  disabled={isSyncingGmail}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-all border border-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGmail ? 'animate-spin text-cyan-400' : ''}`} />
                  {isSyncingGmail ? 'Syncing...' : 'Sync Gmail'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectGmail}
                  title="Disconnect Gmail"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!gmail.configured && (
              <span className="block text-[10px] text-slate-500 text-center">
                Configure GOOGLE_CLIENT_ID in backend/.env
              </span>
            )}
          </div>
        </div>

        {/* 3. Salesforce Integration Card */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 flex flex-col justify-between hover:border-slate-700 transition-all">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <Cloud className="w-5 h-5" />
              </div>
              {salesforce.connected ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Connected
                </span>
              ) : salesforce.configured ? (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  Ready to Connect
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full text-[10px] font-semibold tracking-wide uppercase bg-slate-800 text-slate-400 border border-slate-700">
                  Unconfigured
                </span>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold text-white">Salesforce CRM</h3>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                Reads recently modified Opportunities, Accounts, and Contacts using official REST APIs.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-1.5 text-[11px] text-slate-400">
              <div className="flex items-center justify-between">
                <span>API Version:</span>
                <span className="text-cyan-400 font-mono text-[10px]">v59.0 (Read-Only)</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Account:</span>
                <span className="text-slate-300 font-mono text-[10px] truncate max-w-[140px]">
                  {salesforce.account || 'Not connected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Encryption:</span>
                <span className="text-emerald-400 font-medium">AES-256-GCM</span>
              </div>
            </div>

            {/* Sync Summary Alert */}
            {salesforceSummary && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-300 space-y-0.5">
                <div className="font-semibold">Sync Successful</div>
                <div className="text-[10px] text-slate-400">
                  {salesforceSummary.stored} new stored, {salesforceSummary.duplicatesSkipped} duplicates skipped.
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800/80 space-y-2">
            {!salesforce.connected ? (
              <button
                type="button"
                onClick={handleConnectSalesforce}
                disabled={!salesforce.configured}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:cursor-not-allowed shadow transition-all active:scale-95"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Connect Salesforce
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncSalesforce}
                  disabled={isSyncingSalesforce}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 disabled:opacity-50 transition-all border border-slate-700"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSalesforce ? 'animate-spin text-cyan-400' : ''}`} />
                  {isSyncingSalesforce ? 'Syncing...' : 'Sync Salesforce'}
                </button>
                <button
                  type="button"
                  onClick={handleDisconnectSalesforce}
                  title="Disconnect Salesforce"
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-400 bg-slate-800 hover:bg-slate-700 border border-slate-700 transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {!salesforce.configured && (
              <span className="block text-[10px] text-slate-500 text-center">
                Configure SALESFORCE_CLIENT_ID in backend/.env
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
