import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createId, db, getOrInitSettings, updateSettings } from '../db/db';
import { decodePairingCode, type PairingPayload } from '../lib/pairing';
import { syncWithGoogleSheets, type SyncResult } from '../lib/sync';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type BloodPressureEntry,
  type SyncState,
  type WeightEntry,
} from '../types/vitals';

export interface BpInput {
  id?: string;
  timestamp: string;
  systolic: number;
  diastolic: number;
  pulse: number | null;
  tags: string[];
  notes: string;
}

export interface WeightInput {
  id?: string;
  timestamp: string;
  weightLbs: number;
  bodyFatPct: number | null;
  notes: string;
}

export function useVitals() {
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pendingPairing, setPendingPairing] = useState<PairingPayload | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const isSyncingRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const rawBp = useLiveQuery(() => db.bloodPressure.toArray(), [], []);
  const rawWeight = useLiveQuery(() => db.weight.toArray(), [], []);
  const settingsRecord = useLiveQuery(() => db.settings.get('default'), [], undefined);

  const settings: AppSettings = settingsRecord
    ? {
        ...DEFAULT_SETTINGS,
        ...settingsRecord,
        customTags: settingsRecord.customTags?.length
          ? settingsRecord.customTags
          : [...DEFAULT_SETTINGS.customTags],
      }
    : DEFAULT_SETTINGS;

  const bpEntries = [...rawBp]
    .filter((e) => !e.deleted)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const weightEntries = [...rawWeight]
    .filter((e) => !e.deleted)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const pendingSyncCount =
    rawBp.filter((e) => !e.synced).length + rawWeight.filter((e) => !e.synced).length;

  const isSyncConfigured = Boolean(settings.syncUrl.trim() && settings.syncKey.trim());

  const syncNow = useCallback(
    async (silent = false): Promise<SyncResult> => {
      if (isSyncingRef.current) {
        return { ok: true, pushedBp: 0, pushedWeight: 0, pulledBp: 0, pulledWeight: 0 };
      }
      const currentSettings = await getOrInitSettings();
      if (!currentSettings.syncUrl.trim() || !currentSettings.syncKey.trim()) {
        setSyncState('unconfigured');
        return {
          ok: false,
          pushedBp: 0,
          pushedWeight: 0,
          pulledBp: 0,
          pulledWeight: 0,
          error: 'Sync not configured',
        };
      }
      if (!navigator.onLine) {
        setSyncState('offline');
        if (!silent) showToast('Offline — changes saved locally and will sync when back online.');
        return {
          ok: false,
          pushedBp: 0,
          pushedWeight: 0,
          pulledBp: 0,
          pulledWeight: 0,
          error: 'Offline',
        };
      }

      isSyncingRef.current = true;
      setSyncState('syncing');
      setSyncError(null);

      try {
        const res = await syncWithGoogleSheets();
        if (res.ok) {
          setSyncState('synced');
          if (!silent) {
            const total = res.pushedBp + res.pushedWeight + res.pulledBp + res.pulledWeight;
            showToast(
              total > 0
                ? `Synced with Google Sheets (${res.pushedBp + res.pushedWeight} sent, ${res.pulledBp + res.pulledWeight} received)`
                : 'Already up to date with Google Sheets'
            );
          }
        } else {
          setSyncState('error');
          setSyncError(res.error ?? 'Sync failed');
          if (!silent) showToast(`Sync failed: ${res.error ?? 'Unknown error'}`);
        }
        return res;
      } finally {
        isSyncingRef.current = false;
      }
    },
    [showToast]
  );

  const scheduleAutoSync = useCallback(() => {
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(async () => {
      const s = await getOrInitSettings();
      if (s.autoSync && s.syncUrl.trim() && s.syncKey.trim() && navigator.onLine) {
        void syncNow(true);
      }
    }, 1200);
  }, [syncNow]);

  // Initialize settings, handle #pair=... QR deep link, and run initial sync
  useEffect(() => {
    let active = true;
    (async () => {
      const s = await getOrInitSettings();
      if (!active) return;

      // Check for QR pairing fragment (#pair=...) — never apply silently without user confirmation
      if (window.location.hash.startsWith('#pair=')) {
        const payload = decodePairingCode(window.location.hash);
        // Immediately strip secret token from URL bar
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        if (payload) {
          setPendingPairing(payload);
        } else {
          showToast('Ignored invalid or unsafe pairing link');
        }
      }

      if (!s.syncUrl.trim() || !s.syncKey.trim()) {
        setSyncState('unconfigured');
      } else if (!navigator.onLine) {
        setSyncState('offline');
      } else if (s.autoSync) {
        void syncNow(true);
      }
    })();

    const onOnline = () => {
      void syncNow(true);
    };
    const onOffline = () => {
      setSyncState((prev) => (prev === 'unconfigured' ? prev : 'offline'));
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      active = false;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [showToast, syncNow]);

  const saveBp = useCallback(
    async (input: BpInput) => {
      const now = new Date().toISOString();
      const entry: BloodPressureEntry = {
        id: input.id || createId(),
        timestamp: input.timestamp,
        systolic: Math.round(input.systolic),
        diastolic: Math.round(input.diastolic),
        pulse: input.pulse !== null ? Math.round(input.pulse) : null,
        tags: input.tags,
        notes: input.notes.trim(),
        updatedAt: now,
        deleted: false,
        synced: false,
      };
      await db.bloodPressure.put(entry);
      showToast(input.id ? 'Blood pressure updated' : 'Blood pressure logged');
      scheduleAutoSync();
      return entry;
    },
    [scheduleAutoSync, showToast]
  );

  const deleteBp = useCallback(
    async (id: string) => {
      const existing = await db.bloodPressure.get(id);
      if (!existing) return;
      await db.bloodPressure.put({
        ...existing,
        deleted: true,
        updatedAt: new Date().toISOString(),
        synced: false,
      });
      showToast('Blood pressure reading deleted');
      scheduleAutoSync();
    },
    [scheduleAutoSync, showToast]
  );

  const saveWeight = useCallback(
    async (input: WeightInput) => {
      const now = new Date().toISOString();
      const entry: WeightEntry = {
        id: input.id || createId(),
        timestamp: input.timestamp,
        weightLbs: Math.round(input.weightLbs * 10) / 10,
        bodyFatPct: input.bodyFatPct !== null ? Math.round(input.bodyFatPct * 10) / 10 : null,
        notes: input.notes.trim(),
        updatedAt: now,
        deleted: false,
        synced: false,
      };
      await db.weight.put(entry);
      showToast(input.id ? 'Weight updated' : 'Weight logged');
      scheduleAutoSync();
      return entry;
    },
    [scheduleAutoSync, showToast]
  );

  const deleteWeight = useCallback(
    async (id: string) => {
      const existing = await db.weight.get(id);
      if (!existing) return;
      await db.weight.put({
        ...existing,
        deleted: true,
        updatedAt: new Date().toISOString(),
        synced: false,
      });
      showToast('Weight entry deleted');
      scheduleAutoSync();
    },
    [scheduleAutoSync, showToast]
  );

  const bulkImportBp = useCallback(
    async (entries: BloodPressureEntry[]) => {
      if (entries.length === 0) return;
      await db.bloodPressure.bulkPut(entries.map((e) => ({ ...e, synced: false, deleted: false })));
      showToast(`Imported ${entries.length} blood pressure reading${entries.length === 1 ? '' : 's'}`);
      scheduleAutoSync();
    },
    [scheduleAutoSync, showToast]
  );

  const bulkImportWeight = useCallback(
    async (entries: WeightEntry[]) => {
      if (entries.length === 0) return;
      await db.weight.bulkPut(entries.map((e) => ({ ...e, synced: false, deleted: false })));
      showToast(`Imported ${entries.length} weight entr${entries.length === 1 ? 'y' : 'ies'}`);
      scheduleAutoSync();
    },
    [scheduleAutoSync, showToast]
  );

  const saveSettings = useCallback(
    async (patch: Partial<Omit<AppSettings, 'id'>>) => {
      const updated = await updateSettings(patch);
      if (!updated.syncUrl.trim() || !updated.syncKey.trim()) {
        setSyncState('unconfigured');
      } else if (syncState === 'unconfigured') {
        setSyncState('idle');
      }
      return updated;
    },
    [syncState]
  );

  const confirmPendingPairing = useCallback(async () => {
    if (!pendingPairing) return;
    const { syncUrl, syncKey } = pendingPairing;
    setPendingPairing(null);
    await updateSettings({ syncUrl, syncKey, autoSync: true });
    showToast('Device paired! Syncing your Google Sheet…');
    void syncNow(false);
  }, [pendingPairing, showToast, syncNow]);

  const dismissPendingPairing = useCallback(() => {
    setPendingPairing(null);
    showToast('Pairing link cancelled');
  }, [showToast]);

  return {
    bpEntries,
    weightEntries,
    settings,
    syncState,
    syncError,
    isSyncConfigured,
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
  };
}
