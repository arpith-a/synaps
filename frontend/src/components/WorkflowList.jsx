import React from 'react';
import {
  StatusBadge,
  ConfidenceBadge,
  AppBadge,
  formatDateTime
} from './SharedUI';
import {
  GitCommit,
  Layers,
  Calendar,
  ChevronRight,
  ListFilter
} from 'lucide-react';

export default function WorkflowList({
  workflows = [],
  selectedId,
  onSelectWorkflow,
}) {
  // Sort with newest first using createdAt
  const sortedWorkflows = [...workflows].sort((a, b) => {
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return timeB - timeA;
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
        <div className="flex items-center gap-2">
          <ListFilter className="w-4 h-4 text-cyan-400" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 font-mono">
            Workflows ({sortedWorkflows.length})
          </h2>
        </div>
        <span className="text-[11px] text-slate-500 font-mono">
          Sorted by newest
        </span>
      </div>

      <div className="space-y-2.5 max-h-[calc(100vh-210px)] overflow-y-auto pr-1">
        {sortedWorkflows.map((wf) => {
          const isSelected = wf.id === selectedId;
          const actionsCount = Array.isArray(wf.actions) ? wf.actions.length : 0;

          // Dynamically gather applications from workflow.applications or trigger & actions
          const apps = new Set();
          if (Array.isArray(wf.applications)) {
            wf.applications.forEach((a) => a && apps.add(a));
          }
          if (wf.trigger?.application) {
            apps.add(wf.trigger.application);
          }
          if (Array.isArray(wf.actions)) {
            wf.actions.forEach((act) => act?.application && apps.add(act.application));
          }
          const appList = Array.from(apps);

          return (
            <div
              key={wf.id || Math.random()}
              onClick={() => onSelectWorkflow(wf.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  onSelectWorkflow(wf.id);
                }
              }}
              className={`w-full text-left rounded-xl p-4 transition-all cursor-pointer border ${
                isSelected
                  ? 'bg-slate-900 border-cyan-500/50 shadow-lg shadow-cyan-950/20 ring-1 ring-cyan-500/20'
                  : 'bg-slate-900/50 hover:bg-slate-900/80 border-slate-800/90 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <h3
                  className={`text-sm font-semibold truncate ${
                    isSelected ? 'text-white' : 'text-slate-200'
                  }`}
                  title={wf.name}
                >
                  {wf.name || 'Untitled Workflow'}
                </h3>
                <StatusBadge status={wf.status} />
              </div>

              {wf.description && (
                <p className="text-xs text-slate-400 line-clamp-2 mb-3 leading-relaxed">
                  {wf.description}
                </p>
              )}

              {/* Dynamic Applications tags */}
              {appList.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap mb-3">
                  {appList.slice(0, 3).map((app, i) => (
                    <AppBadge key={i} name={app} />
                  ))}
                  {appList.length > 3 && (
                    <span className="text-[10px] text-slate-500 font-mono">
                      +{appList.length - 3} more
                    </span>
                  )}
                </div>
              )}

              {/* Footer metadata */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 font-mono">
                    <Layers className="w-3 h-3 text-slate-500" />
                    {actionsCount} {actionsCount === 1 ? 'action' : 'actions'}
                  </span>
                  <ConfidenceBadge confidence={wf.confidence} />
                </div>
                <div className="flex items-center gap-1 text-slate-500 text-[10px] font-mono">
                  <Calendar className="w-3 h-3" />
                  {formatDateTime(wf.createdAt)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
