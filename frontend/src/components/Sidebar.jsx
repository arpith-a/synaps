import React from 'react';
import {
  LayoutDashboard,
  GitBranch,
  CheckCircle2,
  Clock,
  Database,
  Server,
  Cpu,
  Layers,
  Zap,
  Radio
} from 'lucide-react';

export default function Sidebar({
  totalCount = 0,
  discoveredCount = 0,
  approvedCount = 0,
  activeFilter = 'all',
  onFilterChange,
  activeTab = 'workflows',
  onTabChange,
  aiStatus,
}) {
  const isAiOnline = aiStatus?.connected || aiStatus?.ollama === 'connected';

  const filterItems = [
    {
      id: 'all',
      label: 'All Workflows',
      count: totalCount,
      icon: GitBranch,
    },
    {
      id: 'discovered',
      label: 'Discovered',
      count: discoveredCount,
      icon: Clock,
      color: 'text-amber-400',
    },
    {
      id: 'approved',
      label: 'Approved',
      count: approvedCount,
      icon: CheckCircle2,
      color: 'text-emerald-400',
    },
  ];

  return (
    <aside className="w-full lg:w-64 shrink-0 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-slate-950/40 p-4 lg:min-h-[calc(100vh-61px)]">
      <div className="space-y-6">
        {/* Navigation Category */}
        <div>
          <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
            Navigation
          </span>
          <nav className="mt-2 space-y-1">
            <button
              type="button"
              onClick={() => onTabChange && onTabChange('workflows')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                activeTab === 'workflows'
                  ? 'text-cyan-300 bg-cyan-500/10 border border-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <LayoutDashboard className={`w-4 h-4 ${activeTab === 'workflows' ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span>Workflows Engine</span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                {totalCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange && onTabChange('datasources')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                activeTab === 'datasources'
                  ? 'text-cyan-300 bg-cyan-500/10 border border-cyan-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Zap className={`w-4 h-4 ${activeTab === 'datasources' ? 'text-cyan-400' : 'text-slate-500'}`} />
                <span>Data Sources</span>
              </div>
              <span className="flex h-2 w-2 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
              </span>
            </button>
          </nav>
        </div>

        {/* Workflow Filters (Visible in workflows tab) */}
        {activeTab === 'workflows' && (
          <div>
            <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 font-mono">
              Filter Status
            </span>
            <div className="mt-2 space-y-1">
              {filterItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeFilter === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onFilterChange(item.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/40 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon
                        className={`w-3.5 h-3.5 ${item.color || (isActive ? 'text-cyan-400' : 'text-slate-500')}`}
                      />
                      <span>{item.label}</span>
                    </div>
                    <span
                      className={`text-[11px] font-mono px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-cyan-500/20 text-cyan-300 font-bold'
                          : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* System Info Box */}
      <div className="mt-8 pt-4 border-t border-slate-800/80">
        <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-300 font-mono">
            <Server className="w-3.5 h-3.5 text-cyan-400" />
            <span>Local Architecture</span>
          </div>

          <div className="space-y-1.5 text-[11px] font-mono">
            <div className="flex items-center justify-between text-slate-400">
              <span className="flex items-center gap-1.5">
                <Database className="w-3 h-3 text-slate-500" />
                Storage
              </span>
              <span className="text-slate-200 font-medium">Local JSON</span>
            </div>

            <div className="flex items-center justify-between text-slate-400">
              <span className="flex items-center gap-1.5">
                <Cpu className="w-3 h-3 text-slate-500" />
                Backend
              </span>
              <span className="text-slate-200 font-medium">:3000 (Express)</span>
            </div>

            <div className="flex items-center justify-between text-slate-400">
              <span className="flex items-center gap-1.5">
                <Layers className="w-3 h-3 text-slate-500" />
                AI Inference
              </span>
              <span
                className={`font-medium ${
                  isAiOnline ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {isAiOnline ? 'Ollama' : 'Offline'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
