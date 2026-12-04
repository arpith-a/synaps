import React from 'react';
import { formatDateTime } from './SharedUI';
import { Database, Globe, Mail, Cloud, Cpu, ArrowRight } from 'lucide-react';

export default function RecentActivityList({ logs = [], isLoading = false, onRefresh }) {
  // Sort logs descending (newest first)
  const sortedLogs = [...logs].sort((a, b) => {
    const tA = a.timestamp ? new Date(a.timestamp).getTime() : 0;
    const tB = b.timestamp ? new Date(b.timestamp).getTime() : 0;
    return tB - tA;
  });

  function getAppBadge(app, source) {
    const appLower = (app || '').toLowerCase();
    if (appLower.includes('gmail')) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
          <Mail className="w-3 h-3" />
          Gmail
        </span>
      );
    }
    if (appLower.includes('salesforce')) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-500/10 text-blue-400 border border-blue-500/20">
          <Cloud className="w-3 h-3" />
          Salesforce
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
        <Globe className="w-3 h-3" />
        {app || 'Browser'}
      </span>
    );
  }

  function getSourceLabel(source) {
    if (source === 'chrome_extension') return 'Observer (Browser)';
    if (source === 'gmail_api') return 'Gmail API (Sync)';
    if (source === 'salesforce_api') return 'Salesforce API (Sync)';
    return source || 'Direct Ingest';
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/30 p-6 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-cyan-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
            Recent Observed Activity Events
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span>{sortedLogs.length} Total Events Stored</span>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="text-slate-400 hover:text-cyan-400 transition-colors text-[11px]"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-xs text-slate-500">Loading activity events...</div>
      ) : sortedLogs.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
          No activity logs recorded yet. Start the Chrome Observer or sync an integration to see live events.
        </div>
      ) : (
        <div className="divide-y divide-slate-800/60 max-h-96 overflow-y-auto pr-1">
          {sortedLogs.slice(0, 30).map((log) => {
            const meta = log.metadata || {};
            const summary =
              meta.subject ||
              meta.recordName ||
              meta.label ||
              log.pageTitle ||
              log.url ||
              'User Interaction';

            return (
              <div key={log.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {getAppBadge(log.application, log.source)}
                    <span className="font-mono text-[11px] font-semibold text-slate-200">
                      {log.eventType}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-mono text-slate-400 bg-slate-950 border border-slate-800">
                      {getSourceLabel(log.source)}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-300 truncate font-mono">
                    {summary}
                  </p>

                  {meta.sender && (
                    <span className="text-[10px] text-slate-500 block truncate">
                      From: {meta.sender}
                    </span>
                  )}
                  {meta.objectType && (
                    <span className="text-[10px] text-slate-500 block">
                      Object: {meta.objectType} {meta.fields?.Amount ? `| Amount: $${meta.fields.Amount}` : ''}
                    </span>
                  )}
                </div>

                <div className="text-right text-[10px] font-mono text-slate-500 shrink-0">
                  {formatDateTime(log.timestamp)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
