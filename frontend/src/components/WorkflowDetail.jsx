import React, { useState } from 'react';
import {
  StatusBadge,
  ConfidenceBadge,
  AppBadge,
  TriggerNode,
  ActionNode,
  IntegrationList,
  DataFlowList,
  ConfirmationModal,
  formatDateTime
} from './SharedUI';
import {
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
  ShieldCheck,
  FileText,
  AlertCircle,
  HelpCircle,
  Hash,
  Database
} from 'lucide-react';

export default function WorkflowDetail({
  workflow,
  onApprove,
  isApproving,
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  if (!workflow) {
    return (
      <div className="h-full flex items-center justify-center p-8 rounded-2xl border border-dashed border-slate-800 text-slate-500 text-xs">
        Select a workflow from the list to inspect its execution plan and requirements.
      </div>
    );
  }

  const isApproved = (workflow.status || '').toLowerCase() === 'approved';

  // Sort actions by order safely
  const actions = Array.isArray(workflow.actions) ? [...workflow.actions] : [];
  actions.sort((a, b) => {
    const ordA = a?.order !== undefined ? a.order : 0;
    const ordB = b?.order !== undefined ? b.order : 0;
    return ordA - ordB;
  });

  const sourceIds = Array.isArray(workflow.sourceEventIds)
    ? workflow.sourceEventIds
    : [];

  const handleConfirmApproval = async () => {
    try {
      await onApprove(workflow.id);
      setIsModalOpen(false);
    } catch {
      // Error handled by parent toast/state
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner & Title Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 shadow-sm backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2.5 flex-wrap">
              <StatusBadge status={workflow.status} />
              <ConfidenceBadge confidence={workflow.confidence} />
              <span className="text-[11px] font-mono text-slate-500">
                ID: {workflow.id ? workflow.id.substring(0, 8) + '...' : 'Unknown'}
              </span>
            </div>

            <h2 className="text-xl font-bold tracking-tight text-white font-mono">
              {workflow.name || 'Untitled Workflow'}
            </h2>

            {workflow.description && (
              <p className="text-xs text-slate-300 leading-relaxed">
                {workflow.description}
              </p>
            )}

            {/* Timestamps */}
            <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-400 font-mono">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                Discovered: {formatDateTime(workflow.createdAt)}
              </span>
              {workflow.approvedAt && (
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Approved: {formatDateTime(workflow.approvedAt)}
                </span>
              )}
            </div>
          </div>

          {/* Action Button: Approve Workflow */}
          <div className="shrink-0 flex flex-col items-end gap-2">
            {!isApproved ? (
              <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                disabled={isApproving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-950/40 transition-all active:scale-95"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve Workflow
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20">
                <CheckCircle2 className="w-4 h-4" />
                <span>Approved</span>
              </div>
            )}

            <span className="text-[10px] text-slate-500 max-w-[200px] text-right">
              {isApproved
                ? 'Ready for automation setup in the next stage.'
                : 'Marks as reviewed. Does not execute automation.'}
            </span>
          </div>
        </div>
      </div>

      {/* Visual Workflow Flow: The Core Demo Feature */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/30 p-6">
        <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200 font-mono">
              Inferred Execution Flow
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            {actions.length + 1} Total Steps
          </span>
        </div>

        <div className="space-y-2 max-w-xl mx-auto py-2">
          {/* 1. Trigger */}
          <TriggerNode trigger={workflow.trigger} />

          {/* Connector down to Action 1 if actions exist */}
          {actions.length > 0 && (
            <div className="flex justify-center my-1.5">
              <div className="p-1 rounded-full bg-slate-900 border border-slate-800 text-slate-500">
                <svg
                  className="w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 5v14M19 12l-7 7-7-7" />
                </svg>
              </div>
            </div>
          )}

          {/* 2. Actions List */}
          {actions.map((act, index) => (
            <ActionNode
              key={index}
              action={act}
              index={index}
              isLast={index === actions.length - 1}
            />
          ))}
        </div>
      </div>

      {/* Grid: Automation Requirements & Inferred Data Flow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Required Integrations */}
        <IntegrationList integrations={workflow.requiredIntegrations} />

        {/* Data Flow */}
        <DataFlowList dataFlow={workflow.dataFlow} />
      </div>

      {/* Activity Evidence Section */}
      {sourceIds.length > 0 && (
        <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4">
          <div className="flex items-center gap-2 mb-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
              Supporting Activity Evidence
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mb-3">
            Inferred by local Ollama model from {sourceIds.length} observed chronological activity log events.
          </p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {sourceIds.map((id, idx) => (
              <span
                key={idx}
                className="px-2 py-0.5 rounded bg-slate-950 font-mono text-[10px] text-slate-400 border border-slate-800"
              >
                {id}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      <ConfirmationModal
        isOpen={isModalOpen}
        title="Approve Discovered Workflow?"
        message={`Are you sure you want to approve "${workflow.name || 'this workflow'}"? This marks the workflow as verified and approved in local storage. It will NOT trigger or execute any automated tasks.`}
        onConfirm={handleConfirmApproval}
        onCancel={() => setIsModalOpen(false)}
        confirmText="Approve"
        cancelText="Cancel"
        isLoading={isApproving}
      />
    </div>
  );
}
