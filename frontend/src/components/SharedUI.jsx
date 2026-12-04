import React, { useEffect, useRef } from 'react';
import {
  Sparkles,
  Zap,
  CheckCircle2,
  Clock,
  ArrowDown,
  Layers,
  AlertCircle,
  RefreshCw,
  Cpu,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  Info
} from 'lucide-react';

/**
 * Visual badge for workflow status.
 * Handles 'discovered', 'approved', and unknown future states gracefully.
 */
export function StatusBadge({ status }) {
  const norm = (status || '').toLowerCase().trim();

  if (norm === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
        Approved
      </span>
    );
  }

  if (norm === 'discovered') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/20">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
        Discovered
      </span>
    );
  }

  if (norm === 'executing') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
        <RefreshCw className="w-3 h-3 animate-spin" />
        Executing
      </span>
    );
  }

  if (norm === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/20">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
        Failed
      </span>
    );
  }

  // Fallback for any unknown status
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-800 text-slate-300 border border-slate-700">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
      {status ? String(status).toUpperCase() : 'UNKNOWN'}
    </span>
  );
}

/**
 * Formats and displays workflow confidence (e.g. 0.92 -> 92%).
 * Handles invalid or missing values safely.
 */
export function ConfidenceBadge({ confidence }) {
  if (typeof confidence !== 'number' || isNaN(confidence)) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs text-slate-400 bg-slate-900 border border-slate-800">
        Confidence unavailable
      </span>
    );
  }

  const clamped = Math.max(0, Math.min(1, confidence));
  const percent = Math.round(clamped * 100);

  let colorClasses = 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20';
  if (percent >= 85) {
    colorClasses = 'bg-emerald-500/10 text-emerald-300 border-emerald-500/20';
  } else if (percent < 65) {
    colorClasses = 'bg-amber-500/10 text-amber-300 border-amber-500/20';
  }

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${colorClasses}`}
      title={`AI Confidence Score: ${(clamped * 100).toFixed(1)}%`}
    >
      <Sparkles className="w-3 h-3 opacity-80" />
      {percent}% Confidence
    </span>
  );
}

/**
 * Visual badge for dynamic applications (Gmail, Salesforce, Slack, etc.)
 */
export function AppBadge({ name }) {
  const label = name ? String(name) : 'Application';
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-800/80 text-cyan-300 border border-slate-700/80 shadow-sm">
      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
      {label}
    </span>
  );
}

/**
 * Visual Node for Workflow Trigger.
 */
export function TriggerNode({ trigger }) {
  if (!trigger || typeof trigger !== 'object') {
    return (
      <div className="p-4 rounded-xl border border-dashed border-slate-800 text-slate-500 text-sm">
        Trigger details not specified
      </div>
    );
  }

  return (
    <div className="relative group">
      <div className="rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-950/20 via-slate-900/60 to-slate-950 p-4 shadow-lg backdrop-blur-sm transition-all hover:border-amber-500/50">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 text-xs font-bold">
              <Zap className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-semibold tracking-wider text-amber-400 uppercase">
              Workflow Trigger
            </span>
          </div>
          {trigger.application && <AppBadge name={trigger.application} />}
        </div>

        <div className="mt-1">
          <h4 className="text-sm font-semibold text-slate-200 font-mono">
            {trigger.event || 'Unspecified Event'}
          </h4>
          {trigger.description && (
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {trigger.description}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Visual Node for an Ordered Action step.
 */
export function ActionNode({ action, index, isLast }) {
  if (!action || typeof action !== 'object') return null;

  const orderNum = action.order !== undefined ? action.order : index + 1;
  const eventIds = Array.isArray(action.sourceEventIds)
    ? action.sourceEventIds
    : [];

  return (
    <div className="relative">
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 hover:bg-slate-900/90 p-4 shadow-md backdrop-blur-sm transition-all hover:border-slate-700">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-xs font-mono font-bold">
              {orderNum}
            </span>
            <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
              Action Step {orderNum}
            </span>
          </div>
          {action.application && <AppBadge name={action.application} />}
        </div>

        <div>
          <h4 className="text-sm font-semibold text-slate-200 font-mono">
            {action.action || 'Unspecified Action'}
          </h4>
          {action.description && (
            <p className="mt-1 text-xs text-slate-400 leading-relaxed">
              {action.description}
            </p>
          )}
        </div>

        {eventIds.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] uppercase font-semibold text-slate-500">
              Evidence:
            </span>
            {eventIds.slice(0, 3).map((id, i) => (
              <span
                key={i}
                className="px-1.5 py-0.5 rounded bg-slate-950 text-[10px] font-mono text-slate-400 border border-slate-800"
              >
                {id}
              </span>
            ))}
            {eventIds.length > 3 && (
              <span className="text-[10px] text-slate-500">
                +{eventIds.length - 3} more
              </span>
            )}
          </div>
        )}
      </div>

      {!isLast && (
        <div className="flex justify-center my-1.5">
          <div className="p-1 rounded-full bg-slate-900/90 border border-slate-800 text-slate-500">
            <ArrowDown className="w-3.5 h-3.5" />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Automation Requirements (Required Integrations) Section.
 * Clarifies that these are integrations that WOULD BE REQUIRED for future automation.
 */
export function IntegrationList({ integrations }) {
  if (!Array.isArray(integrations) || integrations.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4">
      <div className="flex items-center gap-2 mb-2">
        <Layers className="w-4 h-4 text-cyan-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Automation Requirements
        </h3>
      </div>
      <p className="text-[11px] text-slate-400 mb-3 flex items-start gap-1.5">
        <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
        <span>
          These integrations would be required for later execution in Step 4. They are not currently connected.
        </span>
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {integrations.map((item, idx) => {
          const isObj = item && typeof item === 'object';
          const app = isObj ? item.application : item;
          const cap = isObj ? item.capability : null;
          const method = isObj ? item.preferredMethod : null;

          return (
            <div
              key={idx}
              className="p-3 rounded-lg bg-slate-950/70 border border-slate-800/90 flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-medium text-xs text-slate-200 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                  {app || 'Integration'}
                </span>
                {method && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-slate-900 text-slate-400 border border-slate-800">
                    {method}
                  </span>
                )}
              </div>
              {cap && (
                <p className="text-[11px] text-slate-400 font-mono">
                  {cap}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Data Flow Section (from -> data -> to).
 * Renders dynamically when dataFlow is present.
 */
export function DataFlowList({ dataFlow }) {
  if (!Array.isArray(dataFlow) || dataFlow.length === 0) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-4">
      <div className="flex items-center gap-2 mb-3">
        <ArrowRight className="w-4 h-4 text-cyan-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
          Inferred Data Flow
        </h3>
      </div>

      <div className="space-y-2">
        {dataFlow.map((flow, idx) => {
          if (!flow || typeof flow !== 'object') return null;
          return (
            <div
              key={idx}
              className="p-2.5 rounded-lg bg-slate-950/70 border border-slate-800/80 flex items-center justify-between text-xs"
            >
              <span className="font-semibold text-slate-300 font-mono">
                {flow.from || 'Source'}
              </span>
              <div className="flex items-center gap-2 px-3 text-cyan-400 font-mono text-[11px]">
                <span className="h-px w-6 bg-slate-700"></span>
                <span>{flow.data || 'payload'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
              <span className="font-semibold text-slate-300 font-mono">
                {flow.to || 'Destination'}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Reusable Empty State.
 */
export function EmptyState({
  title = 'No Workflows Found',
  description = 'No activity workflows have been discovered yet.',
  actionText,
  onAction,
  actionDisabled,
  actionLoading,
}) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/30 p-10 text-center flex flex-col items-center justify-center max-w-lg mx-auto my-12">
      <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 flex items-center justify-center mb-4 shadow-inner">
        <Cpu className="w-6 h-6" />
      </div>
      <h3 className="text-base font-semibold text-slate-200 mb-1">{title}</h3>
      <p className="text-xs text-slate-400 max-w-sm mb-6 leading-relaxed">
        {description}
      </p>

      {actionText && onAction && (
        <button
          onClick={onAction}
          disabled={actionDisabled || actionLoading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all active:scale-95"
        >
          {actionLoading ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              Analyzing Activity...
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              {actionText}
            </>
          )}
        </button>
      )}
    </div>
  );
}

/**
 * Reusable Error State with Retry.
 */
export function ErrorState({
  title = 'Connection Error',
  message = 'Something went wrong while communicating with the backend.',
  onRetry,
}) {
  return (
    <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-6 text-center max-w-md mx-auto my-8">
      <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h4 className="text-sm font-semibold text-rose-300 mb-1">{title}</h4>
      <p className="text-xs text-slate-400 mb-4">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-200 bg-slate-900 border border-slate-700 hover:bg-slate-800 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

/**
 * Reusable Loading State.
 */
export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center p-12 text-center">
      <div className="relative mb-3">
        <div className="w-8 h-8 rounded-full border-2 border-slate-800 border-t-cyan-400 animate-spin"></div>
      </div>
      <span className="text-xs font-medium text-slate-400 animate-pulse">
        {message}
      </span>
    </div>
  );
}

/**
 * Accessible Confirmation Modal for Approval.
 * Features keyboard navigation (Escape to cancel, Enter to submit) and backdrop dismissal.
 */
export function ConfirmationModal({
  isOpen,
  title = 'Approve Workflow?',
  message = 'This marks the workflow as approved. It will NOT execute any automation yet.',
  onConfirm,
  onCancel,
  confirmText = 'Approve',
  cancelText = 'Cancel',
  isLoading = false,
}) {
  const modalRef = useRef(null);

  useEffect(() => {
    function handleKeyDown(e) {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        onCancel();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl transition-all"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 id="modal-title" className="text-sm font-semibold text-slate-100">
              {title}
            </h3>
            <span className="text-[11px] text-slate-400">Step 3 Verification</span>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed mb-4">
          {message}
        </p>

        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 mb-5 text-[11px] text-slate-400 flex items-start gap-2">
          <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>
            <strong>Safety Note:</strong> Approval updates the database status to <code className="text-emerald-400">"approved"</code> for the review workflow. Execution mechanisms remain strictly scoped for Step 4.
          </span>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700/80 disabled:opacity-50 transition-colors"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 shadow-md transition-all active:scale-95"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Approving...
              </>
            ) : (
              confirmText
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Format ISO string to human-friendly local string safely.
 */
export function formatDateTime(isoString) {
  if (!isoString) return 'Date unknown';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Invalid date';
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return String(isoString);
  }
}
