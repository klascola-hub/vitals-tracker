export interface BloodPressureEntry {
  id: string;
  timestamp: string; // ISO 8601 UTC
  systolic: number;
  diastolic: number;
  pulse: number | null;
  tags: string[];
  notes: string;
  updatedAt: string; // ISO 8601 UTC
  deleted?: boolean;
  synced?: boolean;
}

export interface WeightEntry {
  id: string;
  timestamp: string; // ISO 8601 UTC
  weightLbs: number;
  bodyFatPct: number | null;
  notes: string;
  updatedAt: string; // ISO 8601 UTC
  deleted?: boolean;
  synced?: boolean;
}

export type ThemeMode = 'system' | 'light' | 'dark';

export interface AppSettings {
  id: 'default';
  goalWeightLbs: number | null;
  customTags: string[];
  syncUrl: string;
  syncKey: string;
  autoSync: boolean;
  lastSyncedAt: string | null;
  theme: ThemeMode;
  patientName: string;
}

export type AhaCategory = 'normal' | 'elevated' | 'stage1' | 'stage2' | 'crisis';

export type DateRangeKey = '7d' | '30d' | '90d' | '1y' | 'all';

export type SyncState = 'idle' | 'syncing' | 'synced' | 'offline' | 'error' | 'unconfigured';

export type TabKey = 'dashboard' | 'charts' | 'history' | 'report' | 'settings';

export const DEFAULT_TAGS: string[] = [
  'Morning',
  'Evening',
  'Meds Taken',
  'Caffeine',
  'Post-Exercise',
  'Stressed',
];

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  goalWeightLbs: null,
  customTags: [...DEFAULT_TAGS],
  syncUrl: '',
  syncKey: '',
  autoSync: true,
  lastSyncedAt: null,
  theme: 'system',
  patientName: '',
};
