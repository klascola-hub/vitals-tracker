import React from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Cloud,
  CloudOff,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  AlertCircle,
  X,
} from 'lucide-react';
import type { SyncState, TabKey, ThemeMode } from '../types/vitals';

interface LayoutProps {
  activeTab: TabKey;
  onTabChange: (tab: TabKey) => void;
  onOpenLog: () => void;
  syncState: SyncState;
  pendingSyncCount: number;
  onSyncNow: () => void;
  isDark: boolean;
  onToggleTheme: (next: ThemeMode) => void;
  toast: string | null;
  updateAvailable?: boolean;
  onApplyUpdate?: () => void;
  onDismissUpdate?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'charts', label: 'Charts', icon: BarChart3 },
  { key: 'history', label: 'History', icon: History },
  { key: 'report', label: 'Report', icon: FileText },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  onOpenLog,
  syncState,
  pendingSyncCount,
  onSyncNow,
  isDark,
  onToggleTheme,
  toast,
  updateAvailable,
  onApplyUpdate,
  onDismissUpdate,
  children,
}) => {
  const renderSyncPill = () => {
    if (syncState === 'unconfigured') {
      return (
        <button
          onClick={() => onTabChange('settings')}
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          title="Connect Google Sheets sync in Settings"
        >
          <Cloud className="h-3.5 w-3.5 text-slate-400" />
          <span className="hidden sm:inline">Local only</span>
        </button>
      );
    }

    if (syncState === 'syncing') {
      return (
        <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Syncing</span>
        </div>
      );
    }

    if (syncState === 'offline') {
      return (
        <button
          onClick={onSyncNow}
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
          title="Offline — changes queued locally"
        >
          <CloudOff className="h-3.5 w-3.5" />
          <span>Offline{pendingSyncCount > 0 ? ` (${pendingSyncCount})` : ''}</span>
        </button>
      );
    }

    if (syncState === 'error') {
      return (
        <button
          onClick={onSyncNow}
          className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300"
          title="Sync error — tap to retry"
        >
          <AlertCircle className="h-3.5 w-3.5" />
          <span>Retry sync</span>
        </button>
      );
    }

    return (
      <button
        onClick={onSyncNow}
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300"
        title="Synced with Google Sheets — tap to sync now"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">
          {pendingSyncCount > 0 ? `Sync (${pendingSyncCount})` : 'Synced'}
        </span>
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 md:flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r border-slate-200/80 bg-white dark:border-slate-800/80 dark:bg-slate-900/95">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-sm shadow-rose-500/25">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight">Vitals</div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Blood Pressure & Weight
            </div>
          </div>
        </div>

        <div className="px-4 pb-3">
          <button
            onClick={onOpenLog}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-rose-600/25 transition hover:bg-rose-700 active:scale-[0.99]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            Log Reading
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center justify-between border-t border-slate-200/80 px-4 py-3 dark:border-slate-800/80">
          {renderSyncPill()}
          <button
            onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
            className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col md:pl-64">
        {/* Mobile Top Bar */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur-md pt-safe dark:border-slate-800/80 dark:bg-slate-900/90 md:hidden">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-sm">
              <Activity className="h-4 w-4" />
            </div>
            <span className="text-base font-bold tracking-tight">Vitals</span>
          </div>
          <div className="flex items-center gap-2">
            {renderSyncPill()}
            <button
              onClick={() => onToggleTheme(isDark ? 'light' : 'dark')}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              onClick={() => onTabChange('settings')}
              className={`rounded-lg p-1.5 transition ${
                activeTab === 'settings'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
              aria-label="Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-7">
          {updateAvailable && (
            <div
              role="status"
              className="no-print mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-950 shadow-xs dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-100"
            >
              <div className="flex items-center gap-2 font-medium">
                <RefreshCw className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                <span>A new version of Vitals is ready.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onApplyUpdate}
                  className="rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-700"
                >
                  Reload to Update
                </button>
                <button
                  type="button"
                  onClick={onDismissUpdate}
                  className="rounded-lg p-1 text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-500/20"
                  aria-label="Dismiss update banner"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation with Center + Log FAB */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/80 bg-white/95 backdrop-blur-md pb-safe dark:border-slate-800/80 dark:bg-slate-900/95 md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2 pt-1.5">
          {[
            { key: 'dashboard' as TabKey, label: 'Home', icon: LayoutDashboard },
            { key: 'charts' as TabKey, label: 'Charts', icon: BarChart3 },
          ].map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium ${
                  active ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}

          <div className="flex justify-center">
            <button
              onClick={onOpenLog}
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-600/35 ring-4 ring-white transition active:scale-95 dark:ring-slate-900"
              aria-label="Log reading"
            >
              <Plus className="h-7 w-7 stroke-[2.5]" />
            </button>
          </div>

          {[
            { key: 'history' as TabKey, label: 'History', icon: History },
            { key: 'report' as TabKey, label: 'Report', icon: FileText },
          ].map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                className={`flex flex-col items-center gap-0.5 py-1 text-[11px] font-medium ${
                  active ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-24 left-1/2 z-50 -translate-x-1/2 md:bottom-6">
          <div className="rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
};
