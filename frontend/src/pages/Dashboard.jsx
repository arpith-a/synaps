import React, { useState, useEffect, useCallback } from 'react';
import {
  getWorkflows,
  getWorkflow,
  approveWorkflow,
  discoverWorkflow,
  getAIStatus,
  getIntegrationsStatus,
  getActivityLogs
} from '../services/api';
import Header from '../components/Header';
import Sidebar from '../components/Sidebar';
import WorkflowList from '../components/WorkflowList';
import WorkflowDetail from '../components/WorkflowDetail';
import DataSourcesPanel from '../components/DataSourcesPanel';
import RecentActivityList from '../components/RecentActivityList';
import {
  LoadingState,
  ErrorState,
  EmptyState
} from '../components/SharedUI';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Dashboard() {
  const [workflows, setWorkflows] = useState([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);

  // Data Sources & Activity Logs
  const [integrations, setIntegrations] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(false);

  // Navigation tab: 'workflows' | 'datasources'
  const [activeTab, setActiveTab] = useState('workflows');

  // Loading & Action states
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  // Error & Toast notice
  const [error, setError] = useState(null);
  const [toast, setToast] = useState(null); // { type: 'success' | 'error' | 'info', message: '' }

  // Filter: 'all' | 'discovered' | 'approved'
  const [activeFilter, setActiveFilter] = useState('all');

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 6000);
  }, []);

  // Fetch all initial data
  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setIsRefreshing(true);
    else setIsLoading(true);
    setError(null);

    try {
      const [fetchedWorkflows, fetchedAi, fetchedIntegrations, fetchedLogs] = await Promise.all([
        getWorkflows().catch((err) => {
          throw err;
        }),
        getAIStatus().catch((err) => ({
          success: false,
          ollama: 'disconnected',
          error: err.message,
        })),
        getIntegrationsStatus().catch(() => null),
        getActivityLogs().catch(() => [])
      ]);

      setWorkflows(fetchedWorkflows);
      setAiStatus(fetchedAi);
      setIntegrations(fetchedIntegrations);
      setActivityLogs(fetchedLogs);

      // Preserve selected workflow or pick first
      setSelectedWorkflowId((prevId) => {
        if (prevId && fetchedWorkflows.some((w) => w.id === prevId)) {
          return prevId;
        }
        return fetchedWorkflows.length > 0 ? fetchedWorkflows[0].id : null;
      });
    } catch (err) {
      console.error('[Dashboard] Fetch error:', err);
      setError(
        err.message ||
          'Failed to connect to the backend server. Make sure it is running on port 3000.'
      );
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  // Refresh only logs & integrations
  const refreshLogsAndStatus = async () => {
    setIsLoadingLogs(true);
    try {
      const [status, logs] = await Promise.all([
        getIntegrationsStatus().catch(() => null),
        getActivityLogs().catch(() => [])
      ]);
      setIntegrations(status);
      setActivityLogs(logs);
    } catch (err) {
      console.warn('[Dashboard] Failed to refresh logs:', err.message);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  // Check URL query parameters for OAuth callbacks
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const integration = params.get('integration');
    const status = params.get('status');
    const msg = params.get('message');

    if (integration && status) {
      setActiveTab('datasources');
      if (status === 'connected') {
        showToast('success', `${integration === 'gmail' ? 'Gmail' : 'Salesforce'} connected successfully! Tokens encrypted.`);
      } else if (status === 'error') {
        showToast('error', `OAuth Error: ${msg || 'Authorization failed'}`);
      }
      // Clean query parameters from URL without reloading
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, [showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Handle Discover Workflow (POST /api/workflows/discover)
  const handleDiscover = async () => {
    if (isDiscovering) return;
    setIsDiscovering(true);

    try {
      const newWorkflow = await discoverWorkflow({ useStoredLogs: true });

      if (newWorkflow) {
        setWorkflows((prev) => {
          // Avoid duplicates
          const filtered = prev.filter((w) => w.id !== newWorkflow.id);
          return [newWorkflow, ...filtered];
        });
        setSelectedWorkflowId(newWorkflow.id);
        setActiveTab('workflows');
        showToast(
          'success',
          `Discovered new workflow: "${newWorkflow.name || 'Untitled'}" via local AI!`
        );
      }
    } catch (err) {
      console.error('[Dashboard] Discovery failed:', err);
      let userMsg = err.message;
      if (err.message.includes('No activity events')) {
        userMsg = 'No activity events are available for analysis in data/logs.json.';
      } else if (
        err.message.includes('Could not connect to Ollama') ||
        err.message.includes('disconnected')
      ) {
        userMsg = 'Local AI is offline. Start Ollama and try again.';
      } else if (err.message.includes('not installed')) {
        userMsg = err.message;
      } else if (
        err.message.includes('failed validation') ||
        err.message.includes('invalid workflow schema')
      ) {
        const details = err.data?.validationErrors;
        userMsg = details
          ? `AI returned an invalid workflow structure: ${details.join(', ')}. Please try again.`
          : 'AI returned an invalid workflow structure. Please try again.';
      }
      showToast('error', userMsg);
    } finally {
      setIsDiscovering(false);
    }
  };

  // Handle Workflow Approval (POST /api/workflows/:id/approve)
  const handleApprove = async (workflowId) => {
    if (isApproving || !workflowId) return;
    setIsApproving(true);

    try {
      const updated = await approveWorkflow(workflowId);

      if (updated) {
        setWorkflows((prev) =>
          prev.map((w) => (w.id === workflowId ? updated : w))
        );
        showToast(
          'success',
          'Workflow approved successfully. Execution has not started.'
        );
      }
    } catch (err) {
      console.error('[Dashboard] Approval failed:', err);
      showToast('error', `Failed to approve workflow: ${err.message}`);
      throw err;
    } finally {
      setIsApproving(false);
    }
  };

  // Filtered workflows list
  const filteredWorkflows = workflows.filter((w) => {
    if (activeFilter === 'discovered') {
      return (w.status || '').toLowerCase() === 'discovered';
    }
    if (activeFilter === 'approved') {
      return (w.status || '').toLowerCase() === 'approved';
    }
    return true;
  });

  const discoveredCount = workflows.filter(
    (w) => (w.status || '').toLowerCase() === 'discovered'
  ).length;

  const approvedCount = workflows.filter(
    (w) => (w.status || '').toLowerCase() === 'approved'
  ).length;

  // Selected workflow object
  const selectedWorkflow =
    workflows.find((w) => w.id === selectedWorkflowId) ||
    filteredWorkflows[0] ||
    null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Top Header */}
      <Header
        aiStatus={aiStatus}
        onRefresh={() => fetchData(true)}
        isRefreshing={isRefreshing}
        onDiscover={handleDiscover}
        isDiscovering={isDiscovering}
      />

      {/* Floating Notification Toast */}
      {toast && (
        <div className="fixed top-16 right-6 z-50 animate-in fade-in slide-in-from-top-3 duration-200">
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl border text-xs max-w-md ${
              toast.type === 'success'
                ? 'bg-slate-900 text-emerald-300 border-emerald-500/30'
                : toast.type === 'error'
                ? 'bg-slate-900 text-rose-300 border-rose-500/30'
                : 'bg-slate-900 text-cyan-300 border-cyan-500/30'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              onClick={() => setToast(null)}
              className="text-slate-400 hover:text-white ml-1 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Body */}
      <div className="flex-1 flex flex-col lg:flex-row max-w-7xl w-full mx-auto">
        {/* Left Sidebar */}
        <Sidebar
          totalCount={workflows.length}
          discoveredCount={discoveredCount}
          approvedCount={approvedCount}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          aiStatus={aiStatus}
        />

        {/* Content Pane */}
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          {isLoading ? (
            <LoadingState message="Connecting to local backend and loading data..." />
          ) : error ? (
            <ErrorState
              title="Backend Connection Failed"
              message={error}
              onRetry={() => fetchData(false)}
            />
          ) : activeTab === 'datasources' ? (
            /* Data Sources Tab View */
            <div className="space-y-6 animate-in fade-in duration-200">
              <DataSourcesPanel
                integrations={integrations}
                onRefreshStatus={refreshLogsAndStatus}
                onNotify={showToast}
                onEventsUpdated={refreshLogsAndStatus}
              />
              <RecentActivityList
                logs={activityLogs}
                isLoading={isLoadingLogs}
                onRefresh={refreshLogsAndStatus}
              />
            </div>
          ) : workflows.length === 0 ? (
            /* Workflows Tab - Empty View */
            <EmptyState
              title="No Workflows Discovered Yet"
              description="Your local database currently has no discovered workflows. You can analyze activity logs stored in data/logs.json using your local Ollama AI model."
              actionText="Discover Workflow"
              onAction={handleDiscover}
              actionDisabled={isDiscovering}
              actionLoading={isDiscovering}
            />
          ) : (
            /* Workflows Tab - Normal View */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start animate-in fade-in duration-200">
              {/* Workflow Cards Column */}
              <div className="xl:col-span-5 w-full">
                {filteredWorkflows.length === 0 ? (
                  <div className="p-8 rounded-xl border border-dashed border-slate-800 text-center text-xs text-slate-500">
                    No workflows match the "{activeFilter}" filter.
                  </div>
                ) : (
                  <WorkflowList
                    workflows={filteredWorkflows}
                    selectedId={selectedWorkflow?.id}
                    onSelectWorkflow={setSelectedWorkflowId}
                  />
                )}
              </div>

              {/* Workflow Details Column */}
              <div className="xl:col-span-7 w-full">
                {selectedWorkflow ? (
                  <WorkflowDetail
                    workflow={selectedWorkflow}
                    onApprove={handleApprove}
                    isApproving={isApproving}
                  />
                ) : (
                  <div className="p-12 text-center border border-dashed border-slate-800 rounded-2xl text-slate-500 text-xs">
                    Select a workflow to view its execution details.
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
