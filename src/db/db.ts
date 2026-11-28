import Dexie, { type Table } from 'dexie';
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type BloodPressureEntry,
  type WeightEntry,
} from '../types/vitals';

class VitalsDatabase extends Dexie {
  bloodPressure!: Table<BloodPressureEntry, string>;
  weight!: Table<WeightEntry, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('VitalsTrackerDB');
    this.version(1).stores({
      bloodPressure: 'id, timestamp, updatedAt, synced, deleted',
      weight: 'id, timestamp, updatedAt, synced, deleted',
      settings: 'id',
    });
  }
}

export const db = new VitalsDatabase();

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getOrInitSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (existing) {
    return {
      ...DEFAULT_SETTINGS,
      ...existing,
      customTags: existing.customTags?.length ? existing.customTags : [...DEFAULT_SETTINGS.customTags],
    };
  }
  await db.settings.put({ ...DEFAULT_SETTINGS });
  return { ...DEFAULT_SETTINGS };
}

export async function updateSettings(patch: Partial<Omit<AppSettings, 'id'>>): Promise<AppSettings> {
  const current = await getOrInitSettings();
  const next: AppSettings = { ...current, ...patch, id: 'default' };
  await db.settings.put(next);
  return next;
}
