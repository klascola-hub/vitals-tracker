import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { ChartsView } from './components/ChartsView';
import { CsvImportModal } from './components/CsvImportModal';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { Layout } from './components/Layout';
import { LogModal, type LogModalMode } from './components/LogModal';
import { ReportView } from './components/ReportView';
import { SettingsView } from './components/SettingsView';
import { usePwaUpdate } from './hooks/usePwaUpdate';
import { useTheme } from './hooks/useTheme';
import { useVitals } from './hooks/useVitals';
import { clearAllLocalData, loadDemoData } from './lib/sampleData';
import type { BloodPressureEntry, TabKey, WeightEntry } from './types/vitals';

export const App: React.FC = () => {
  const {
    bpEntries,
    weightEntries,
    settings,
    syncState,
    syncError,
    pendingSyncCount,
    pendingPairing,
    toast,
    showToast,
    saveBp,
    deleteBp,
    saveWeight,
    deleteWeight,
    bulkImportBp,
    bulkImportWeight,
    saveSettings,
    syncNow,
    confirmPendingPairing,
    dismissPendingPairing,
  } = useVitals();

  const isDark = useTheme(settings.theme);
  const { updateAvailable, checkingForUpdate, checkForUpdate, applyUpdate, dismissUpdate } = usePwaUpdate();

  const handleCheckForUpdate = async () => {
    const result = await checkForUpdate();
    if (result === 'update-found') {
      showToast('Update ready — tap Reload to Update at the top');
    } else if (result === 'up-to-date') {
      showToast(`You’re on the latest version (v${__APP_VERSION__})`);
    } else if (result === 'offline') {
      showToast('Offline — connect to check for updates');
    } else {
      showToast('Update check unavailable in this browser mode');
    }
  };

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [logOpen, setLogOpen] = useState(false);
  const [logMode, setLogMode] = useState<LogModalMode>('bp');
  const [editingBp, setEditingBp] = useState<BloodPressureEntry | null>(null);
  const [editingWeight, setEditingWeight] = useState<WeightEntry | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const openNewLog = (mode: LogModalMode = 'bp') => {
    setEditingBp(null);
    setEditingWeight(null);
    setLogMode(mode);
    setLogOpen(true);
  };

  const openEditBp = (entry: BloodPressureEntry) => {
    setEditingWeight(null);
    setEditingBp(entry);
    setLogOpen(true);
  };

  const openEditWeight = (entry: WeightEntry) => {
    setEditingBp(null);
    setEditingWeight(entry);
    setLogOpen(true);
  };

  const handleLoadDemo = async () => {
    const { bpCount, weightCount } = await loadDemoData();
    showToast(`Loaded ${bpCount} BP & ${weightCount} weight demo entries`);
  };

  const handleClearAll = async () => {
    await clearAllLocalData();
    showToast('Cleared all local entries');
  };

  return (
    <>
      <Layout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenLog={() => openNewLog('bp')}
        syncState={syncState}
        pendingSyncCount={pendingSyncCount}
        onSyncNow={() => void syncNow(false)}
        isDark={isDark}
        onToggleTheme={(next) => void saveSettings({ theme: next })}
        toast={toast}
        updateAvailable={updateAvailable}
        onApplyUpdate={applyUpdate}
        onDismissUpdate={dismissUpdate}
      >
        {activeTab === 'dashboard' && (
          <DashboardView
            bpEntries={bpEntries}
            weightEntries={weightEntries}
            goalWeightLbs={settings.goalWeightLbs}
            isDark={isDark}
            onOpenLog={openNewLog}
            onEditBp={openEditBp}
            onEditWeight={openEditWeight}
            onGoToCharts={() => setActiveTab('charts')}
            onGoToHistory={() => setActiveTab('history')}
            onOpenImport={() => setImportOpen(true)}
            onLoadDemo={handleLoadDemo}
          />
        )}

        {activeTab === 'charts' && (
          <ChartsView
            bpEntries={bpEntries}
            weightEntries={weightEntries}
            goalWeightLbs={settings.goalWeightLbs}
            availableTags={settings.customTags}
            isDark={isDark}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            bpEntries={bpEntries}
            weightEntries={weightEntries}
            availableTags={settings.customTags}
            onEditBp={openEditBp}
            onDeleteBp={deleteBp}
            onEditWeight={openEditWeight}
            onDeleteWeight={deleteWeight}
            onOpenImport={() => setImportOpen(true)}
          />
        )}

        {activeTab === 'report' && (
          <ReportView
            bpEntries={bpEntries}
            weightEntries={weightEntries}
            goalWeightLbs={settings.goalWeightLbs}
            patientName={settings.patientName}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            bpEntries={bpEntries}
            weightEntries={weightEntries}
            syncState={syncState}
            syncError={syncError}
            pendingSyncCount={pendingSyncCount}
            onSaveSettings={saveSettings}
            onSyncNow={() => syncNow(false)}
            onOpenImport={() => setImportOpen(true)}
            onLoadDemo={handleLoadDemo}
            onClearAll={handleClearAll}
            onShowToast={showToast}
            checkingForUpdate={checkingForUpdate}
            onCheckForUpdate={handleCheckForUpdate}
          />
        )}
      </Layout>

      <LogModal
        open={logOpen}
        initialMode={logMode}
        editingBp={editingBp}
        editingWeight={editingWeight}
        availableTags={settings.customTags}
        goalWeightLbs={settings.goalWeightLbs}
        onClose={() => setLogOpen(false)}
        onSaveBp={saveBp}
        onDeleteBp={deleteBp}
        onSaveWeight={saveWeight}
        onDeleteWeight={deleteWeight}
      />

      <CsvImportModal
        open={importOpen}
        existingBp={bpEntries}
        existingWeight={weightEntries}
        onClose={() => setImportOpen(false)}
        onImportBp={bulkImportBp}
        onImportWeight={bulkImportWeight}
      />

      {pendingPairing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pairing-confirm-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-sky-50 p-2 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 id="pairing-confirm-title" className="text-base font-bold">
                  Confirm Device Pairing
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  Only confirm if you created this pairing link or QR code yourself. Your local readings
                  and settings will sync with this Google Apps Script endpoint:
                </p>
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] break-all text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {pendingPairing.syncUrl}
            </div>

            {settings.syncUrl.trim() && (
              <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Sync is already configured on this device. Confirming will overwrite your existing
                  Apps Script URL and Secret Sync Key.
                </span>
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={dismissPendingPairing}
                className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmPendingPairing()}
                className="rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
              >
                Confirm &amp; Pair
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default App;
