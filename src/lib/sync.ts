import { db, getOrInitSettings, updateSettings } from '../db/db';
import { validateSyncConfig } from './pairing';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';

export interface SyncResponse {
  ok: boolean;
  error?: string;
  serverTime?: string;
  bloodPressure?: BloodPressureEntry[];
  weight?: WeightEntry[];
  goalWeightLbs?: number | null;
  customTags?: string[];
  patientName?: string;
}

export interface SyncResult {
  ok: boolean;
  pushedBp: number;
  pushedWeight: number;
  pulledBp: number;
  pulledWeight: number;
  error?: string;
}

/**
 * Last-Write-Wins merge helper for two records with identical IDs.
 */
export function mergeRecordLww<T extends { id: string; updatedAt: string }>(
  local: T | undefined,
  remote: T
): { winner: T; changedLocal: boolean } {
  if (!local) {
    return { winner: remote, changedLocal: true };
  }
  const localMs = new Date(local.updatedAt).getTime();
  const remoteMs = new Date(remote.updatedAt).getTime();
  if (remoteMs > localMs) {
    return { winner: remote, changedLocal: true };
  }
  return { winner: local, changedLocal: false };
}

/**
 * Tests connection and secret key against the deployed Google Apps Script endpoint.
 */
export async function testSyncConnection(syncUrl: string, syncKey: string): Promise<{ ok: boolean; message: string }> {
  const validation = validateSyncConfig(syncUrl, syncKey);
  if (!validation.ok) {
    return { ok: false, message: validation.error ?? 'Invalid sync configuration.' };
  }
  try {
    const res = await fetch(syncUrl.trim(), {
      method: 'POST',
      // text/plain avoids CORS preflight (OPTIONS) which Google Apps Script does not support
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'ping', syncKey: syncKey.trim() }),
      redirect: 'follow',
    });
    if (!res.ok) {
      return { ok: false, message: `HTTP ${res.status}: Could not reach Apps Script endpoint.` };
    }
    const data = (await res.json()) as SyncResponse;
    if (!data.ok) {
      return { ok: false, message: data.error || 'Sync key rejected by Apps Script.' };
    }
    return { ok: true, message: 'Connected! Your Google Sheet is ready to sync.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Network error connecting to Google Apps Script.',
    };
  }
}

/**
 * Performs bidirectional Last-Write-Wins sync with Google Sheets via Apps Script.
 */
export async function syncWithGoogleSheets(): Promise<SyncResult> {
  const settings = await getOrInitSettings();
  if (!settings.syncUrl.trim() || !settings.syncKey.trim()) {
    return { ok: false, pushedBp: 0, pushedWeight: 0, pulledBp: 0, pulledWeight: 0, error: 'Sync not configured' };
  }
  const validation = validateSyncConfig(settings.syncUrl, settings.syncKey);
  if (!validation.ok) {
    return {
      ok: false,
      pushedBp: 0,
      pushedWeight: 0,
      pulledBp: 0,
      pulledWeight: 0,
      error: validation.error ?? 'Invalid sync configuration',
    };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { ok: false, pushedBp: 0, pushedWeight: 0, pulledBp: 0, pulledWeight: 0, error: 'Offline' };
  }

  try {
    const allLocalBp = await db.bloodPressure.toArray();
    const allLocalWeight = await db.weight.toArray();

    const dirtyBp = allLocalBp.filter((e) => !e.synced);
    const dirtyWeight = allLocalWeight.filter((e) => !e.synced);

    const payload = {
      action: 'sync',
      syncKey: settings.syncKey.trim(),
      bloodPressure: dirtyBp,
      weight: dirtyWeight,
      meta: {
        goalWeightLbs: settings.goalWeightLbs,
        customTags: settings.customTags,
        patientName: settings.patientName,
      },
    };

    const res = await fetch(settings.syncUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from Apps Script`);
    }

    const data = (await res.json()) as SyncResponse;
    if (!data.ok) {
      throw new Error(data.error || 'Apps Script returned an error');
    }

    const localBpMap = new Map(allLocalBp.map((e) => [e.id, e]));
    const localWeightMap = new Map(allLocalWeight.map((e) => [e.id, e]));

    let pulledBp = 0;
    let pulledWeight = 0;

    await db.transaction('rw', db.bloodPressure, db.weight, async () => {
      // Mark pushed records as synced
      if (dirtyBp.length > 0) {
        await db.bloodPressure.bulkPut(dirtyBp.map((e) => ({ ...e, synced: true })));
      }
      if (dirtyWeight.length > 0) {
        await db.weight.bulkPut(dirtyWeight.map((e) => ({ ...e, synced: true })));
      }

      // Merge remote BP records
      if (Array.isArray(data.bloodPressure)) {
        const toPutBp: BloodPressureEntry[] = [];
        for (const remote of data.bloodPressure) {
          if (!remote?.id || !remote.timestamp) continue;
          const normalized: BloodPressureEntry = {
            id: String(remote.id),
            timestamp: String(remote.timestamp),
            systolic: Number(remote.systolic),
            diastolic: Number(remote.diastolic),
            pulse: remote.pulse === null || remote.pulse === undefined || Number.isNaN(Number(remote.pulse))
              ? null
              : Number(remote.pulse),
            tags: Array.isArray(remote.tags) ? remote.tags.map(String).filter(Boolean) : [],
            notes: remote.notes ? String(remote.notes) : '',
            updatedAt: remote.updatedAt ? String(remote.updatedAt) : String(remote.timestamp),
            deleted: Boolean(remote.deleted),
            synced: true,
          };
          const local = localBpMap.get(normalized.id);
          const { winner, changedLocal } = mergeRecordLww(local, normalized);
          if (changedLocal) {
            toPutBp.push({ ...winner, synced: true });
            pulledBp += 1;
          }
        }
        if (toPutBp.length > 0) {
          await db.bloodPressure.bulkPut(toPutBp);
        }
      }

      // Merge remote Weight records
      if (Array.isArray(data.weight)) {
        const toPutWeight: WeightEntry[] = [];
        for (const remote of data.weight) {
          if (!remote?.id || !remote.timestamp) continue;
          const normalized: WeightEntry = {
            id: String(remote.id),
            timestamp: String(remote.timestamp),
            weightLbs: Number(remote.weightLbs),
            bodyFatPct:
              remote.bodyFatPct === null ||
              remote.bodyFatPct === undefined ||
              Number.isNaN(Number(remote.bodyFatPct))
                ? null
                : Number(remote.bodyFatPct),
            notes: remote.notes ? String(remote.notes) : '',
            updatedAt: remote.updatedAt ? String(remote.updatedAt) : String(remote.timestamp),
            deleted: Boolean(remote.deleted),
            synced: true,
          };
          const local = localWeightMap.get(normalized.id);
          const { winner, changedLocal } = mergeRecordLww(local, normalized);
          if (changedLocal) {
            toPutWeight.push({ ...winner, synced: true });
            pulledWeight += 1;
          }
        }
        if (toPutWeight.length > 0) {
          await db.weight.bulkPut(toPutWeight);
        }
      }
    });

    const settingsPatch: Partial<Parameters<typeof updateSettings>[0]> = {
      lastSyncedAt: new Date().toISOString(),
    };
    if (settings.goalWeightLbs === null && typeof data.goalWeightLbs === 'number') {
      settingsPatch.goalWeightLbs = data.goalWeightLbs;
    }
    if (!settings.patientName && typeof data.patientName === 'string' && data.patientName) {
      settingsPatch.patientName = data.patientName;
    }
    if (Array.isArray(data.customTags) && data.customTags.length > 0) {
      const mergedTags = Array.from(new Set([...settings.customTags, ...data.customTags]));
      settingsPatch.customTags = mergedTags;
    }
    await updateSettings(settingsPatch);

    return {
      ok: true,
      pushedBp: dirtyBp.length,
      pushedWeight: dirtyWeight.length,
      pulledBp,
      pulledWeight,
    };
  } catch (err) {
    return {
      ok: false,
      pushedBp: 0,
      pushedWeight: 0,
      pulledBp: 0,
      pulledWeight: 0,
      error: err instanceof Error ? err.message : 'Sync failed',
    };
  }
}
