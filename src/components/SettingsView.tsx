import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { format } from 'date-fns';
import {
  Check,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  MIN_SYNC_KEY_LENGTH,
  buildPairingUrl,
  decodePairingCode,
  encodePairingCode,
  generateRandomSyncKey,
  validateSyncConfig,
  type PairingPayload,
} from '../lib/pairing';
import { downloadTextFile, exportBpToCsv, exportWeightToCsv } from '../lib/csv';
import { testSyncConnection } from '../lib/sync';
import {
  DEFAULT_TAGS,
  type AppSettings,
  type BloodPressureEntry,
  type SyncState,
  type ThemeMode,
  type WeightEntry,
} from '../types/vitals';

interface SettingsViewProps {
  settings: AppSettings;
  bpEntries: BloodPressureEntry[];
  weightEntries: WeightEntry[];
  syncState: SyncState;
  syncError: string | null;
  pendingSyncCount: number;
  onSaveSettings: (patch: Partial<Omit<AppSettings, 'id'>>) => Promise<unknown>;
  onSyncNow: () => Promise<unknown>;
  onOpenImport: () => void;
  onLoadDemo: () => Promise<void>;
  onClearAll: () => Promise<void>;
  onShowToast: (msg: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  bpEntries,
  weightEntries,
  syncState,
  syncError,
  pendingSyncCount,
  onSaveSettings,
  onSyncNow,
  onOpenImport,
  onLoadDemo,
  onClearAll,
  onShowToast,
}) => {
  const [goalWeight, setGoalWeight] = useState(
    settings.goalWeightLbs !== null ? String(settings.goalWeightLbs) : ''
  );
  const [patientName, setPatientName] = useState(settings.patientName);
  const [newTag, setNewTag] = useState('');

  const [syncUrl, setSyncUrl] = useState(settings.syncUrl);
  const [syncKey, setSyncKey] = useState(settings.syncKey);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const [showQr, setShowQr] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pairingInput, setPairingInput] = useState('');
  const [pendingCodePair, setPendingCodePair] = useState<PairingPayload | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    setGoalWeight(settings.goalWeightLbs !== null ? String(settings.goalWeightLbs) : '');
    setPatientName(settings.patientName);
    setSyncUrl(settings.syncUrl);
    setSyncKey(settings.syncKey);
  }, [settings]);

  useEffect(() => {
    if (!showQr || !syncUrl.trim() || !syncKey.trim()) {
      setQrDataUrl('');
      return;
    }
    const url = buildPairingUrl({ syncUrl, syncKey });
    QRCode.toDataURL(url, { width: 220, margin: 2 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));

    const timer = window.setTimeout(() => setShowQr(false), 60_000);
    return () => window.clearTimeout(timer);
  }, [showQr, syncUrl, syncKey]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedGoal = goalWeight.trim() ? Number(goalWeight) : null;
    await onSaveSettings({
      goalWeightLbs: parsedGoal && Number.isFinite(parsedGoal) ? Math.round(parsedGoal * 10) / 10 : null,
      patientName: patientName.trim(),
    });
    onShowToast('Goals & profile saved');
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTag.trim();
    if (!clean) return;
    if (!settings.customTags.includes(clean)) {
      await onSaveSettings({ customTags: [...settings.customTags, clean] });
    }
    setNewTag('');
  };

  const handleRemoveTag = async (tag: string) => {
    await onSaveSettings({ customTags: settings.customTags.filter((t) => t !== tag) });
  };

  const handleSaveSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestResult(null);
    const cleanUrl = syncUrl.trim();
    const cleanKey = syncKey.trim();
    if (cleanUrl || cleanKey) {
      const validation = validateSyncConfig(cleanUrl, cleanKey);
      if (!validation.ok) {
        setTestResult({ ok: false, message: validation.error ?? 'Invalid sync configuration.' });
        return;
      }
    }
    await onSaveSettings({ syncUrl: cleanUrl, syncKey: cleanKey });
    onShowToast(cleanUrl && cleanKey ? 'Sync settings saved' : 'Sync configuration cleared');
  };

  const handleTestConnection = async () => {
    setTestResult(null);
    const validation = validateSyncConfig(syncUrl, syncKey);
    if (!validation.ok) {
      setTestResult({ ok: false, message: validation.error ?? 'Invalid sync configuration.' });
      return;
    }
    setTesting(true);
    await onSaveSettings({ syncUrl: syncUrl.trim(), syncKey: syncKey.trim() });
    const res = await testSyncConnection(syncUrl, syncKey);
    setTestResult(res);
    setTesting(false);
  };

  const applyDecodedPairing = async (decoded: PairingPayload) => {
    setSyncUrl(decoded.syncUrl);
    setSyncKey(decoded.syncKey);
    setPairingInput('');
    setPendingCodePair(null);
    await onSaveSettings({ syncUrl: decoded.syncUrl, syncKey: decoded.syncKey, autoSync: true });
    onShowToast('Paired! Syncing with your Google Sheet…');
    await onSyncNow();
  };

  const handleApplyPairingCode = async () => {
    const decoded = decodePairingCode(pairingInput);
    if (!decoded) {
      onShowToast('Invalid or unsafe pairing code / link');
      return;
    }
    if (
      settings.syncUrl.trim() &&
      (settings.syncUrl.trim() !== decoded.syncUrl || settings.syncKey.trim() !== decoded.syncKey)
    ) {
      setPendingCodePair(decoded);
      return;
    }
    await applyDecodedPairing(decoded);
  };

  const handleCopyPairingCode = async () => {
    if (!syncUrl.trim() || !syncKey.trim()) return;
    const code = encodePairingCode({ syncUrl, syncKey });
    await navigator.clipboard.writeText(code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleExportJson = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      bloodPressure: bpEntries,
      weight: weightEntries,
      settings: {
        goalWeightLbs: settings.goalWeightLbs,
        customTags: settings.customTags,
        patientName: settings.patientName,
      },
    };
    downloadTextFile(
      `vitals-backup-${format(new Date(), 'yyyy-MM-dd')}.json`,
      JSON.stringify(backup, null, 2),
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Goals, context tags, Google Sheets sync, QR device pairing, and backups
        </p>
      </div>

      {/* 1. Goals & Appearance */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-bold">Goals & Display</h2>
        <form onSubmit={handleSaveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Goal Weight (lbs)
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              placeholder="e.g. 175"
              value={goalWeight}
              onChange={(e) => setGoalWeight(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Name for Doctor Report (optional)
            </label>
            <input
              type="text"
              placeholder="Shown only on printed PDF"
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Theme:</span>
              <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void onSaveSettings({ theme: mode })}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition ${
                      settings.theme === mode
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
            >
              Save Goals
            </button>
          </div>
        </form>
      </section>

      {/* 2. Context Tags */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Tag className="h-4 w-4 text-rose-500" />
            Blood Pressure Context Tags
          </h2>
          <button
            type="button"
            onClick={() => void onSaveSettings({ customTags: [...DEFAULT_TAGS] })}
            className="text-xs font-medium text-slate-500 hover:underline dark:text-slate-400"
          >
            Reset defaults
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {settings.customTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {tag}
              <button
                type="button"
                onClick={() => void handleRemoveTag(tag)}
                className="rounded-full p-0.5 text-slate-400 hover:text-rose-600"
                aria-label={`Remove ${tag}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>

        <form onSubmit={handleAddTag} className="mt-3 flex gap-2">
          <input
            type="text"
            placeholder="Add custom tag (e.g. Low Sodium, Travel, Fasting)…"
            value={newTag}
            onChange={(e) => setNewTag(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* 3. Google Sheets Sync & QR Pairing */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Cloud className="h-4 w-4 text-sky-500" />
              Google Sheets Sync (Apps Script)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Your credentials are saved only in this device’s local browser storage—never in GitHub.
            </p>
          </div>
          {settings.lastSyncedAt && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Last synced: {format(new Date(settings.lastSyncedAt), 'MMM d, h:mm a')}
            </span>
          )}
        </div>

        <form onSubmit={handleSaveSync} className="mt-4 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Apps Script Web App URL
            </label>
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/.../exec"
              value={syncUrl}
              onChange={(e) => setSyncUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Secret Sync Key (min {MIN_SYNC_KEY_LENGTH} chars)
              </label>
              <button
                type="button"
                onClick={() => setSyncKey(generateRandomSyncKey())}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                <KeyRound className="h-3 w-3" />
                Generate strong key
              </button>
            </div>
            <div className="relative">
              <input
                type={showKey ? 'text' : 'password'}
                placeholder={`Paste SYNC_KEY (${MIN_SYNC_KEY_LENGTH}+ chars) or click Generate strong key`}
                value={syncKey}
                onChange={(e) => setSyncKey(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-10 text-xs font-mono dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label={showKey ? 'Hide key' : 'Show key'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={settings.autoSync}
              onChange={(e) => void onSaveSettings({ autoSync: e.target.checked })}
              className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
            />
            Automatically sync after logging or editing readings
          </label>

          {testResult && (
            <div
              className={`rounded-xl px-3.5 py-2 text-xs font-medium ${
                testResult.ok
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
              }`}
            >
              {testResult.message}
            </div>
          )}

          {syncError && !testResult && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              Last sync error: {syncError}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-900"
            >
              Save Sync Config
            </button>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {testing ? 'Testing…' : 'Test Connection'}
            </button>
            <button
              type="button"
              onClick={() => void onSyncNow()}
              disabled={syncState === 'syncing'}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
              Sync Now{pendingSyncCount > 0 ? ` (${pendingSyncCount} pending)` : ''}
            </button>
          </div>
        </form>

        {/* QR Code Pairing */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <QrCode className="h-4 w-4 text-sky-500" />
                Pair Another Device (Phone ↔ Desktop)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Scan the QR code with your phone camera to copy your sync setup in one tap.
              </p>
            </div>
            {syncUrl.trim() && syncKey.trim() && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQr((v) => !v)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {showQr ? 'Hide QR Code' : 'Show QR Code'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyPairingCode}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
            )}
          </div>

          {showQr && qrDataUrl && (
            <div className="mt-4 flex flex-col items-center rounded-2xl bg-slate-50 p-4 text-center dark:bg-slate-800/60">
              <img src={qrDataUrl} alt="Device pairing QR code" className="rounded-xl bg-white p-2 shadow-xs" />
              <p className="mt-2 max-w-sm text-[11px] text-slate-500 dark:text-slate-400">
                Keep this QR code private—it contains your Secret Sync Key inside a client-side URL hash
                (never sent to GitHub servers) and auto-hides after 60 seconds.
              </p>
            </div>
          )}

          <div className="mt-3 flex gap-2">
            <input
              type="text"
              placeholder="Or paste a pairing code / link from another device…"
              value={pairingInput}
              onChange={(e) => {
                setPairingInput(e.target.value);
                if (pendingCodePair) setPendingCodePair(null);
              }}
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <button
              type="button"
              onClick={handleApplyPairingCode}
              disabled={!pairingInput.trim()}
              className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-40 dark:bg-white dark:text-slate-900"
            >
              Pair Device
            </button>
          </div>

          {pendingCodePair && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-100">
              <p className="font-semibold">Replace existing sync configuration?</p>
              <p className="mt-1 font-mono text-[11px] break-all">{pendingCodePair.syncUrl}</p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void applyDecodedPairing(pendingCodePair)}
                  className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                >
                  Confirm &amp; Replace
                </button>
                <button
                  type="button"
                  onClick={() => setPendingCodePair(null)}
                  className="rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-500/20"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4. Data Import, Export & Local Storage */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-bold">Data Migration & Backups</h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Currently stored locally: {bpEntries.length} blood pressure readings, {weightEntries.length} weight entries
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV (MyFitnessPal / Sheets)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vitals-bp-${format(new Date(), 'yyyy-MM-dd')}.csv`,
                exportBpToCsv(bpEntries)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export BP CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `vitals-weight-${format(new Date(), 'yyyy-MM-dd')}.csv`,
                exportWeightToCsv(weightEntries)
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export Weight CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            Full JSON Backup
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void onLoadDemo()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Load 90-Day Demo Data
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-rose-600 dark:text-rose-400">
                Clear all local entries?
              </span>
              <button
                type="button"
                onClick={async () => {
                  await onClearAll();
                  setConfirmClear(false);
                }}
                className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Yes, Clear Local
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-500"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Local Data
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
