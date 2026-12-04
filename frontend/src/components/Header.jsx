import React from 'react';
import {
  Sparkles,
  RefreshCw,
  Cpu,
  CheckCircle,
  AlertTriangle,
  PlayCircle
} from 'lucide-react';

export default function Header({
  aiStatus,
  onRefresh,
  isRefreshing,
  onDiscover,
  isDiscovering,
}) {
  const isAiOnline = aiStatus?.connected || aiStatus?.ollama === 'connected';
  const modelName = aiStatus?.model;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md px-6 py-3.5 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 max-w-7xl mx-auto">
        {/* Brand & Subtitle */}
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-900/20">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white font-mono">
                WorkFlow<span className="text-cyan-400">OS</span>
              </h1>
              <span className="text-[10px] px-1.5 py-0.5 rounded uppercase font-semibold font-mono tracking-wider bg-slate-800 text-slate-400 border border-slate-700">
                v1.0 • Step 3
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-medium">
              AI Workflow Discovery & Command Center
            </p>
          </div>
        </div>

        {/* Right side controls */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Local AI Status Indicator */}
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono transition-all ${
              isAiOnline
                ? 'bg-emerald-950/30 text-emerald-300 border-emerald-500/30'
                : 'bg-rose-950/30 text-rose-300 border-rose-500/30'
            }`}
            title={
              isAiOnline
                ? `Local Ollama is running. Model: ${modelName || 'configured'}`
                : aiStatus?.error || 'Local Ollama instance is not reachable'
            }
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isAiOnline
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)] animate-pulse'
                  : 'bg-rose-400'
              }`}
            ></span>
            <span className="font-medium">
              {isAiOnline ? (
                <>
                  Local AI Online
                  {modelName && (
                    <span className="ml-1 text-[11px] opacity-75 font-normal">
                      ({modelName})
                    </span>
                  )}
                </>
              ) : (
                'Local AI Offline'
              )}
            </span>
          </div>

          {/* Refresh Button */}
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing || isDiscovering}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-300 bg-slate-900 border border-slate-800 hover:bg-slate-800 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
            title="Refresh workflows and AI status"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-cyan-400' : ''}`}
            />
            <span>Refresh</span>
          </button>

          {/* Discover Workflow Action Button */}
          <button
            type="button"
            onClick={onDiscover}
            disabled={isDiscovering || isRefreshing}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl text-xs font-semibold text-white bg-gradient-to-r from-cyan-600 via-sky-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-cyan-950/50 transition-all active:scale-95"
            title="Analyze activity logs with local Ollama to discover new workflow"
          >
            {isDiscovering ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Analyzing Activity...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-cyan-200" />
                <span>Discover Workflow</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
