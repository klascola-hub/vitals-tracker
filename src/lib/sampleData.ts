import { db, createId, updateSettings } from '../db/db';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';

/**
 * Generates 90 days of realistic blood pressure and weight data showing gradual improvement
 * so the user can explore charts, AM/PM comparisons, tag filters, correlation, and PDF reports immediately.
 */
export async function loadDemoData(): Promise<{ bpCount: number; weightCount: number }> {
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const bpEntries: BloodPressureEntry[] = [];
  const weightEntries: WeightEntry[] = [];
  const updatedAt = new Date().toISOString();

  // Deterministic pseudo-random helper so demo data looks clean and realistic
  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let daysAgo = 89; daysAgo >= 0; daysAgo--) {
    const progress = (89 - daysAgo) / 89; // 0 -> 1 over 90 days
    const baseDate = new Date(now - daysAgo * dayMs);

    // Weight: roughly 5-6 days/week, gently trending from 196 lbs down to ~186 lbs
    if (rand() < 0.8) {
      const wDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 7, 15, 0);
      const noise = (rand() - 0.5) * 1.8;
      const weightLbs = Math.round((196 - progress * 10 + noise) * 10) / 10;
      const includeBf = daysAgo % 4 === 0;
      const bodyFatPct = includeBf ? Math.round((24.5 - progress * 2.1 + (rand() - 0.5) * 0.4) * 10) / 10 : null;
      weightEntries.push({
        id: createId(),
        timestamp: wDate.toISOString(),
        weightLbs,
        bodyFatPct,
        notes: daysAgo === 0 ? 'Morning weigh-in' : '',
        updatedAt,
        deleted: false,
        synced: false,
      });
    }

    // Morning BP reading ~70% of days
    if (rand() < 0.72) {
      const mDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 7, 30 + Math.floor(rand() * 40), 0);
      const tookMeds = rand() < 0.8;
      const caffeine = rand() < 0.25;
      const sysBase = 136 - progress * 14 + (caffeine ? 6 : 0) - (tookMeds ? 3 : 0);
      const diaBase = 86 - progress * 8 + (caffeine ? 3 : 0) - (tookMeds ? 2 : 0);
      const tags = ['Morning'];
      if (tookMeds) tags.push('Meds Taken');
      if (caffeine) tags.push('Caffeine');
      bpEntries.push({
        id: createId(),
        timestamp: mDate.toISOString(),
        systolic: Math.round(sysBase + (rand() - 0.5) * 10),
        diastolic: Math.round(diaBase + (rand() - 0.5) * 7),
        pulse: Math.round(66 + (rand() - 0.5) * 10),
        tags,
        notes: caffeine ? 'After morning coffee' : '',
        updatedAt,
        deleted: false,
        synced: false,
      });
    }

    // Evening BP reading ~55% of days
    if (rand() < 0.55) {
      const eDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 19, 15 + Math.floor(rand() * 90), 0);
      const postEx = rand() < 0.2;
      const stressed = rand() < 0.18;
      const sysBase = 139 - progress * 13 + (stressed ? 9 : 0) - (postEx ? 5 : 0);
      const diaBase = 88 - progress * 7 + (stressed ? 5 : 0) - (postEx ? 3 : 0);
      const tags = ['Evening'];
      if (postEx) tags.push('Post-Exercise');
      if (stressed) tags.push('Stressed');
      bpEntries.push({
        id: createId(),
        timestamp: eDate.toISOString(),
        systolic: Math.round(sysBase + (rand() - 0.5) * 10),
        diastolic: Math.round(diaBase + (rand() - 0.5) * 7),
        pulse: Math.round(70 + (postEx ? 6 : 0) + (rand() - 0.5) * 10),
        tags,
        notes: stressed ? 'Long workday' : postEx ? '30 min brisk walk' : '',
        updatedAt,
        deleted: false,
        synced: false,
      });
    }
  }

  await db.transaction('rw', db.bloodPressure, db.weight, async () => {
    await db.bloodPressure.bulkPut(bpEntries);
    await db.weight.bulkPut(weightEntries);
  });

  await updateSettings({ goalWeightLbs: 180 });
  return { bpCount: bpEntries.length, weightCount: weightEntries.length };
}

export async function clearAllLocalData(): Promise<void> {
  await db.transaction('rw', db.bloodPressure, db.weight, async () => {
    await db.bloodPressure.clear();
    await db.weight.clear();
  });
}
