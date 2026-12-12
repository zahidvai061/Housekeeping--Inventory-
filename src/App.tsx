import { useCallback, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate.tsx';
import { BackupSecurityView } from './components/BackupSecurityView.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { LayoutShell, type AppTab } from './components/LayoutShell.tsx';
import { MasterInventoryView } from './components/MasterInventoryView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { WeeklyEntryView } from './components/WeeklyEntryView.tsx';
import { fetchStoreData, getAuthStatus, setMemoryToken } from './lib/api.ts';
import type {
  AuthStatusResponse,
  AuthUser,
  Product,
  WeeklyReport,
} from './types.ts';

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [reports, setReports] = useState<WeeklyReport[]>([]);
  const [users, setUsers] = useState<Array<AuthUser & { createdAt: string }>>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await getAuthStatus();
      setAuthStatus(status);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach store server.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadStore = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchStoreData();
      setProducts(data.products);
      setCategories(data.categories);
      setReports(data.reports);
      setUsers(data.users);
      setSelectedReportId((prev) => {
        if (prev && data.reports.some((r) => r.id === prev)) return prev;
        return data.reports[0]?.id ?? null;
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load store data.');
    }
  }, []);

  useEffect(() => {
    void checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    if (user) {
      void loadStore();
    }
  }, [user, loadStore]);

  const handleSignOut = () => {
    setMemoryToken(null);
    setUser(null);
    setProducts([]);
    setReports([]);
    setUsers([]);
    setActiveTab('dashboard');
    void checkStatus();
  };

  if (loading && !authStatus) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0B1F3A] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">
            Loading Housekeeping Store...
          </p>
        </div>
      </div>
    );
  }

  if (error && !user && !authStatus) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <h1 className="text-lg font-bold text-[#0B1F3A]">Connection Issue</h1>
          <p className="text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={checkStatus}
            className="min-h-[44px] px-5 py-2 text-sm font-semibold text-white bg-[#0B1F3A] rounded-lg cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!user && authStatus) {
    return (
      <AuthGate
        status={authStatus}
        onAuthenticated={(signedUser) => {
          setUser(signedUser);
        }}
      />
    );
  }

  if (!user) return null;

  return (
    <LayoutShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      user={user}
      onSignOut={handleSignOut}
    >
      {error && (
        <div
          role="alert"
          className="mb-6 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-xs font-medium text-red-800 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadStore}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Reload
          </button>
        </div>
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          products={products}
          categories={categories}
          reports={reports}
          onNavigate={setActiveTab}
          onOpenLatestReport={() => {
            if (reports[0]) setSelectedReportId(reports[0].id);
            setActiveTab('reports');
          }}
        />
      )}

      {activeTab === 'weekly-entry' && (
        <WeeklyEntryView
          products={products}
          categories={categories}
          onSubmitted={async (report) => {
            await loadStore();
            setSelectedReportId(report.id);
            setActiveTab('reports');
          }}
        />
      )}

      {activeTab === 'master-list' && (
        <MasterInventoryView
          products={products}
          categories={categories}
          onRefresh={loadStore}
        />
      )}

      {activeTab === 'reports' && (
        <ReportsView
          reports={reports}
          selectedReportId={selectedReportId}
          onSelectReport={setSelectedReportId}
          onStartNewCount={() => setActiveTab('weekly-entry')}
        />
      )}

      {activeTab === 'backup' && (
        <BackupSecurityView
          currentUser={user}
          users={users}
          products={products}
          reports={reports}
          onRefresh={loadStore}
        />
      )}
    </LayoutShell>
  );
}
