import { useCallback, useEffect, useMemo, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { AiAnalystPage } from './components/AiAnalystPage.tsx';
import { AnomalyCentrePage } from './components/AnomalyCentrePage.tsx';
import { AuthScreen } from './components/AuthScreen.tsx';
import { BranchDossierDrawer } from './components/BranchDossierDrawer.tsx';
import { BranchPerformancePage } from './components/BranchPerformancePage.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { OverviewPage } from './components/OverviewPage.tsx';
import { SetupModal } from './components/SetupModal.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { OFFLINE_REFERENCE_DATASET } from './data/referenceDataset.ts';
import type {
  AuthStatusResponse,
  AuthTokenResponse,
  BranchRecord,
  CurrencyScale,
  DashboardPayload,
  DatePreset,
  NavPage,
  UserRole,
} from './types/financial.ts';
import {
  computePresetDateRange,
  filterAnomaliesByRange,
  filterTrendsByRange,
} from './utils/dateRange.ts';

export default function App() {
  // Strictly in-memory session token (never localStorage or sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('controller');
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activePage, setActivePage] = useState<NavPage>('overview');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [dashboardError, setDashboardError] = useState<{
    code?: string;
    message: string;
  } | null>(null);
  const [isOfflineSample, setIsOfflineSample] = useState(false);

  // Global Workspace Filters
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [currencyScale, setCurrencyScale] = useState<CurrencyScale>('exact');

  // Modals, Drawers & Cross-page handoff
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [dossierBranch, setDossierBranch] = useState<BranchRecord | null>(null);
  const [analystPrefill, setAnalystPrefill] = useState<string | null>(null);

  const checkAuthStatus = useCallback(async (silent = false) => {
    if (!silent) {
      setAuthLoading(true);
    }
    setAuthStatusError(null);

    let lastError: string | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch('/api/auth/status');
        if (!res.ok) {
          throw new Error(`Authentication service returned HTTP ${res.status}.`);
        }
        const data = (await res.json()) as AuthStatusResponse;
        setAuthStatus(data);
        setAuthStatusError(null);
        setAuthLoading(false);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err.message : 'Unable to reach authentication service.';
        if (attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }

    if (!silent) {
      setAuthStatusError(lastError || 'Unable to verify authentication status.');
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    void checkAuthStatus();
  }, [checkAuthStatus]);

  useEffect(() => {
    if (token) return;
    const handleFocus = () => {
      void checkAuthStatus(true);
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [checkAuthStatus, token]);

  const handleUnauthorized = useCallback(() => {
    setToken(null);
    setDashboard(null);
    setIsOfflineSample(false);
    void checkAuthStatus();
  }, [checkAuthStatus]);

  const fetchDashboard = useCallback(
    async (bearerToken: string) => {
      setLoadingDashboard(true);
      setDashboardError(null);
      try {
        const res = await fetch('/api/dashboard', {
          headers: { Authorization: `Bearer ${bearerToken}` },
        });
        if (res.status === 401) {
          handleUnauthorized();
          return;
        }
        const data = (await res.json().catch(() => ({}))) as DashboardPayload & {
          error?: string;
          code?: string;
        };
        if (!res.ok) {
          if (data.code === 'WEBHOOK_NOT_CONFIGURED') {
            setDashboard(OFFLINE_REFERENCE_DATASET);
            setIsOfflineSample(true);
            setDashboardError(null);
            return;
          }
          setDashboardError({
            code: data.code,
            message: data.error || `Financial feed returned HTTP ${res.status}.`,
          });
          return;
        }
        setDashboard(data);
        setIsOfflineSample(false);
      } catch {
        setDashboardError({
          code: 'NETWORK_ERROR',
          message: 'Unable to reach the Express dashboard proxy.',
        });
      } finally {
        setLoadingDashboard(false);
      }
    },
    [handleUnauthorized]
  );

  const handleAuthenticated = useCallback(
    (auth: AuthTokenResponse) => {
      setToken(auth.token);
      setRole(auth.role);
      void fetchDashboard(auth.token);
    },
    [fetchDashboard]
  );

  const handleLogout = useCallback(async () => {
    const current = token;
    setToken(null);
    setDashboard(null);
    setIsOfflineSample(false);
    setDossierBranch(null);
    if (current) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${current}` },
      }).catch(() => undefined);
    }
    void checkAuthStatus();
  }, [checkAuthStatus, token]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    if (!token) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [token]);

  const activeData = dashboard;
  const allTrends = activeData?.trends ?? [];
  const allBranches = activeData?.branches ?? [];
  const allAnomalies = activeData?.anomalies ?? [];

  const handleSelectDatePreset = useCallback(
    (preset: Exclude<DatePreset, 'custom'>) => {
      setDatePreset(preset);
      const { from, to } = computePresetDateRange(allTrends, preset);
      setFromDate(from);
      setToDate(to);
    },
    [allTrends]
  );

  const handleFromDateChange = (value: string) => {
    setDatePreset('custom');
    setFromDate(value);
  };

  const handleToDateChange = (value: string) => {
    setDatePreset('custom');
    setToDate(value);
  };

  const handleResetFilters = () => {
    setDatePreset('all');
    setFromDate('');
    setToDate('');
    setSelectedBranch('all');
  };

  const filteredTrends = useMemo(
    () => filterTrendsByRange(allTrends, fromDate, toDate),
    [allTrends, fromDate, toDate]
  );

  const filteredBranches = useMemo(() => {
    if (selectedBranch === 'all') return allBranches;
    return allBranches.filter((b) => b.name === selectedBranch);
  }, [allBranches, selectedBranch]);

  const filteredAnomalies = useMemo(() => {
    const dateScoped = filterAnomaliesByRange(allAnomalies, fromDate, toDate);
    if (selectedBranch === 'all') return dateScoped;
    return dateScoped.filter(
      (a) => a.branch.toLowerCase() === selectedBranch.toLowerCase()
    );
  }, [allAnomalies, fromDate, selectedBranch, toDate]);

  const handleAskAnalystAboutBranch = (branchName: string) => {
    setDossierBranch(null);
    setAnalystPrefill(
      `Analyse ${branchName}'s recent P&L performance, budget utilisation, and any attributed financial anomalies in GBP.`
    );
    setActivePage('analyst');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-xs font-mono text-[#787482]">
        Verifying workspace session...
      </div>
    );
  }

  if (authStatusError || !authStatus) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-[#E5E2EE] p-8 space-y-4">
          <div className="text-xs font-medium text-[#BE123C]">Authentication Unavailable</div>
          <h1 className="font-display text-2xl text-[#0A0A0C]">Unable to reach FinSight server</h1>
          <p className="text-xs text-[#52505A] leading-relaxed">
            {authStatusError || 'The authentication status check did not complete.'}
          </p>
          <button
            type="button"
            onClick={() => void checkAuthStatus()}
            className="px-4 py-2.5 bg-[#0A0A0C] text-white text-xs font-medium hover:bg-[#4C1D95] transition-colors cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <AuthScreen
        authStatus={authStatus}
        onAuthenticated={handleAuthenticated}
        onRefreshAuthStatus={() => checkAuthStatus(true)}
      />
    );
  }

  const showToolbar = activePage !== 'analyst';

  return (
    <WorkspaceShell
      activePage={activePage}
      onNavigate={setActivePage}
      role={role}
      onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      onOpenSetup={() => setSetupOpen(true)}
      onRefresh={() => void fetchDashboard(token)}
      refreshing={loadingDashboard}
      onLogout={() => void handleLogout()}
      showToolbar={showToolbar}
      datePreset={datePreset}
      onSelectDatePreset={handleSelectDatePreset}
      fromDate={fromDate}
      toDate={toDate}
      onFromDateChange={handleFromDateChange}
      onToDateChange={handleToDateChange}
      filteredPeriodCount={filteredTrends.length}
      totalPeriodCount={allTrends.length}
      onResetFilters={handleResetFilters}
      branches={allBranches.map((b) => ({ id: b.id, name: b.name }))}
      selectedBranch={selectedBranch}
      onSelectBranch={setSelectedBranch}
      currencyScale={currencyScale}
      onChangeCurrencyScale={setCurrencyScale}
    >
      {activePage === 'analyst' ? (
        <AiAnalystPage
          token={token}
          prefillPrompt={analystPrefill}
          onClearPrefill={() => setAnalystPrefill(null)}
          onUnauthorized={handleUnauthorized}
          onOpenSetup={() => setSetupOpen(true)}
        />
      ) : loadingDashboard && !activeData ? (
        <div className="space-y-6">
          <div className="h-20 border border-[#E5E2EE] bg-[#FAF9FC] animate-pulse" />
          <div className="h-32 border border-[#E5E2EE] bg-[#FAF9FC] animate-pulse" />
          <div className="h-80 border border-[#E5E2EE] bg-[#FAF9FC] animate-pulse" />
        </div>
      ) : !activeData ? (
        <div className="max-w-2xl mx-auto my-12 border border-[#E5E2EE] bg-white p-8 space-y-6">
          <div className="space-y-2">
            <div className="text-xs font-medium text-[#6D28D9]">
              {dashboardError?.code === 'WEBHOOK_NOT_CONFIGURED'
                ? 'Webhook Configuration Required'
                : 'Financial Feed Unavailable'}
            </div>
            <h1 className="font-display text-3xl text-[#0A0A0C]">
              {dashboardError?.code === 'WEBHOOK_NOT_CONFIGURED'
                ? 'Connect your SterlingBridge n8n ledger feed'
                : 'Unable to load financial telemetry'}
            </h1>
            <p className="text-sm text-[#52505A] leading-relaxed">
              {dashboardError?.message ||
                'Configure N8N_DASHBOARD_URL and N8N_API_KEY in server environment secrets to stream live GBP financial telemetry.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setSetupOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0A0A0C] text-white text-xs font-medium hover:bg-[#4C1D95] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>View Connection &amp; Setup</span>
            </button>

            <button
              type="button"
              onClick={() => void fetchDashboard(token)}
              className="px-4 py-2.5 border border-[#E5E2EE] text-xs font-medium text-[#0A0A0C] hover:border-[#0A0A0C] transition-colors cursor-pointer"
            >
              Retry Live Feed
            </button>

            <button
              type="button"
              onClick={() => {
                setDashboard(OFFLINE_REFERENCE_DATASET);
                setIsOfflineSample(true);
                setDashboardError(null);
              }}
              className="px-4 py-2.5 border border-[#6D28D9] text-xs font-medium text-[#6D28D9] hover:bg-[#FAF9FC] transition-colors cursor-pointer"
            >
              Load Offline Reference Preview
            </button>
          </div>
        </div>
      ) : activePage === 'overview' ? (
        <OverviewPage
          payload={activeData}
          filteredTrends={filteredTrends}
          filteredBranches={filteredBranches}
          filteredAnomalies={filteredAnomalies}
          selectedBranch={selectedBranch}
          onSelectBranch={setSelectedBranch}
          fromDate={fromDate}
          toDate={toDate}
          currencyScale={currencyScale}
          isOfflineSample={isOfflineSample}
          onRetryLive={() => void fetchDashboard(token)}
          onOpenSetup={() => setSetupOpen(true)}
          onNavigate={setActivePage}
          onOpenDossier={setDossierBranch}
        />
      ) : activePage === 'branches' ? (
        <BranchPerformancePage
          branches={filteredBranches}
          currencyScale={currencyScale}
          onOpenDossier={setDossierBranch}
        />
      ) : (
        <AnomalyCentrePage
          anomalies={filteredAnomalies}
          groupCriticalCount={activeData.summary.criticalAlerts}
          groupHighCount={activeData.summary.highAlerts}
          currencyScale={currencyScale}
        />
      )}

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        branches={allBranches}
        currencyScale={currencyScale}
        onNavigate={setActivePage}
        onSelectBranch={setSelectedBranch}
        onSelectDatePreset={handleSelectDatePreset}
        onToggleCurrencyScale={() =>
          setCurrencyScale((prev) => (prev === 'exact' ? 'compact' : 'exact'))
        }
        onOpenSetup={() => setSetupOpen(true)}
        onOpenBranchDossier={setDossierBranch}
      />

      <SetupModal open={setupOpen} onClose={() => setSetupOpen(false)} token={token} />

      <BranchDossierDrawer
        branch={dossierBranch}
        anomalies={allAnomalies}
        currencyScale={currencyScale}
        onClose={() => setDossierBranch(null)}
        onAskAnalyst={handleAskAnalystAboutBranch}
      />
    </WorkspaceShell>
  );
}
