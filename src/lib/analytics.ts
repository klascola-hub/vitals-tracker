import {
  type AhaCategory,
  type BloodPressureEntry,
  type DateRangeKey,
  type WeightEntry,
} from '../types/vitals';

export interface AhaCategoryInfo {
  key: AhaCategory;
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  badgeClass: string;
  dotClass: string;
}

export const AHA_CATEGORIES: Record<AhaCategory, AhaCategoryInfo> = {
  normal: {
    key: 'normal',
    label: 'Normal',
    shortLabel: 'Normal',
    description: '<120 and <80 mmHg',
    color: '#10b981',
    badgeClass: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  elevated: {
    key: 'elevated',
    label: 'Elevated',
    shortLabel: 'Elevated',
    description: '120–129 and <80 mmHg',
    color: '#f59e0b',
    badgeClass: 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  stage1: {
    key: 'stage1',
    label: 'Stage 1 High',
    shortLabel: 'Stage 1',
    description: '130–139 or 80–89 mmHg',
    color: '#f97316',
    badgeClass: 'bg-orange-100 text-orange-800 dark:bg-orange-500/20 dark:text-orange-300',
    dotClass: 'bg-orange-500',
  },
  stage2: {
    key: 'stage2',
    label: 'Stage 2 High',
    shortLabel: 'Stage 2',
    description: '≥140 or ≥90 mmHg',
    color: '#ef4444',
    badgeClass: 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  crisis: {
    key: 'crisis',
    label: 'Hypertensive Crisis',
    shortLabel: 'Crisis',
    description: '>180 or >120 mmHg',
    color: '#991b1b',
    badgeClass: 'bg-red-200 text-red-950 dark:bg-red-700/40 dark:text-red-200',
    dotClass: 'bg-red-700',
  },
};

export const AHA_ORDER: AhaCategory[] = ['normal', 'elevated', 'stage1', 'stage2', 'crisis'];

/**
 * Classifies blood pressure per AHA/ACC guidelines.
 */
export function classifyBp(systolic: number, diastolic: number): AhaCategory {
  if (systolic > 180 || diastolic > 120) return 'crisis';
  if (systolic >= 140 || diastolic >= 90) return 'stage2';
  if (systolic >= 130 || diastolic >= 80) return 'stage1';
  if (systolic >= 120 && diastolic < 80) return 'elevated';
  return 'normal';
}

export function getRangeCutoffMs(range: DateRangeKey, nowMs = Date.now()): number | null {
  const day = 24 * 60 * 60 * 1000;
  switch (range) {
    case '7d':
      return nowMs - 7 * day;
    case '30d':
      return nowMs - 30 * day;
    case '90d':
      return nowMs - 90 * day;
    case '1y':
      return nowMs - 365 * day;
    case 'all':
      return null;
  }
}

export function filterByDateRange<T extends { timestamp: string }>(
  items: T[],
  range: DateRangeKey,
  nowMs = Date.now()
): T[] {
  const cutoff = getRangeCutoffMs(range, nowMs);
  if (cutoff === null) return items;
  return items.filter((item) => new Date(item.timestamp).getTime() >= cutoff);
}

export interface BpSummary {
  count: number;
  avgSys: number | null;
  avgDia: number | null;
  avgPulse: number | null;
  minSys: number | null;
  maxSys: number | null;
  minDia: number | null;
  maxDia: number | null;
  avgCategory: AhaCategory | null;
  zoneCounts: Record<AhaCategory, number>;
  zonePercents: Record<AhaCategory, number>;
}

export function computeBpSummary(entries: BloodPressureEntry[]): BpSummary {
  const zoneCounts: Record<AhaCategory, number> = {
    normal: 0,
    elevated: 0,
    stage1: 0,
    stage2: 0,
    crisis: 0,
  };
  const zonePercents: Record<AhaCategory, number> = {
    normal: 0,
    elevated: 0,
    stage1: 0,
    stage2: 0,
    crisis: 0,
  };

  if (entries.length === 0) {
    return {
      count: 0,
      avgSys: null,
      avgDia: null,
      avgPulse: null,
      minSys: null,
      maxSys: null,
      minDia: null,
      maxDia: null,
      avgCategory: null,
      zoneCounts,
      zonePercents,
    };
  }

  let sumSys = 0;
  let sumDia = 0;
  let sumPulse = 0;
  let pulseCount = 0;
  let minSys = Infinity;
  let maxSys = -Infinity;
  let minDia = Infinity;
  let maxDia = -Infinity;

  for (const e of entries) {
    sumSys += e.systolic;
    sumDia += e.diastolic;
    if (e.systolic < minSys) minSys = e.systolic;
    if (e.systolic > maxSys) maxSys = e.systolic;
    if (e.diastolic < minDia) minDia = e.diastolic;
    if (e.diastolic > maxDia) maxDia = e.diastolic;
    if (typeof e.pulse === 'number' && Number.isFinite(e.pulse)) {
      sumPulse += e.pulse;
      pulseCount += 1;
    }
    zoneCounts[classifyBp(e.systolic, e.diastolic)] += 1;
  }

  const avgSys = Math.round(sumSys / entries.length);
  const avgDia = Math.round(sumDia / entries.length);
  const avgPulse = pulseCount > 0 ? Math.round(sumPulse / pulseCount) : null;

  for (const cat of AHA_ORDER) {
    zonePercents[cat] = Math.round((zoneCounts[cat] / entries.length) * 100);
  }

  return {
    count: entries.length,
    avgSys,
    avgDia,
    avgPulse,
    minSys,
    maxSys,
    minDia,
    maxDia,
    avgCategory: classifyBp(avgSys, avgDia),
    zoneCounts,
    zonePercents,
  };
}

export interface TimeOfDaySummary {
  morning: BpSummary;
  midday: BpSummary;
  evening: BpSummary;
}

export function classifyTimeOfDay(entry: BloodPressureEntry): 'morning' | 'midday' | 'evening' {
  const lowerTags = entry.tags.map((t) => t.toLowerCase());
  const hasMorning = lowerTags.includes('morning');
  const hasEvening = lowerTags.includes('evening');
  if (hasMorning && !hasEvening) return 'morning';
  if (hasEvening && !hasMorning) return 'evening';

  const hour = new Date(entry.timestamp).getHours();
  if (hour >= 4 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'midday';
  return 'evening';
}

export function computeTimeOfDayBreakdown(entries: BloodPressureEntry[]): TimeOfDaySummary {
  const morning: BloodPressureEntry[] = [];
  const midday: BloodPressureEntry[] = [];
  const evening: BloodPressureEntry[] = [];

  for (const e of entries) {
    const bucket = classifyTimeOfDay(e);
    if (bucket === 'morning') morning.push(e);
    else if (bucket === 'midday') midday.push(e);
    else evening.push(e);
  }

  return {
    morning: computeBpSummary(morning),
    midday: computeBpSummary(midday),
    evening: computeBpSummary(evening),
  };
}

export interface TagComparisonRow {
  tag: string;
  count: number;
  avgSys: number;
  avgDia: number;
  avgPulse: number | null;
  deltaSysVsWithout: number | null;
  deltaDiaVsWithout: number | null;
}

export function computeTagBreakdown(entries: BloodPressureEntry[]): TagComparisonRow[] {
  const tagMap = new Map<string, BloodPressureEntry[]>();
  for (const e of entries) {
    for (const tag of e.tags) {
      const list = tagMap.get(tag) ?? [];
      list.push(e);
      tagMap.set(tag, list);
    }
  }

  const rows: TagComparisonRow[] = [];
  for (const [tag, withTag] of tagMap.entries()) {
    const withoutTag = entries.filter((e) => !e.tags.includes(tag));
    const sumWith = computeBpSummary(withTag);
    const sumWithout = computeBpSummary(withoutTag);

    if (sumWith.avgSys === null || sumWith.avgDia === null) continue;

    rows.push({
      tag,
      count: withTag.length,
      avgSys: sumWith.avgSys,
      avgDia: sumWith.avgDia,
      avgPulse: sumWith.avgPulse,
      deltaSysVsWithout: sumWithout.avgSys !== null ? sumWith.avgSys - sumWithout.avgSys : null,
      deltaDiaVsWithout: sumWithout.avgDia !== null ? sumWith.avgDia - sumWithout.avgDia : null,
    });
  }

  return rows.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export interface WeightSummary {
  count: number;
  latest: WeightEntry | null;
  avg7d: number | null;
  avg30d: number | null;
  min: number | null;
  max: number | null;
  weeklyRateLbs: number | null; // lbs per week over recent 30d window
  deltaToGoal: number | null;
  latestBodyFatPct: number | null;
}

/**
 * Computes linear regression slope in lbs/week for a set of weight entries.
 */
export function computeWeeklyWeightRate(entries: WeightEntry[]): number | null {
  if (entries.length < 2) return null;
  const sorted = [...entries].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const t0 = new Date(sorted[0].timestamp).getTime();
  const tLast = new Date(sorted[sorted.length - 1].timestamp).getTime();
  const spanDays = (tLast - t0) / (24 * 60 * 60 * 1000);
  if (spanDays < 2) return null;

  const xs = sorted.map((e) => (new Date(e.timestamp).getTime() - t0) / (7 * 24 * 60 * 60 * 1000));
  const ys = sorted.map((e) => e.weightLbs);
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  if (den === 0) return null;
  return Math.round((num / den) * 100) / 100;
}

export function computeWeightSummary(
  allEntries: WeightEntry[],
  goalWeightLbs: number | null,
  nowMs = Date.now()
): WeightSummary {
  if (allEntries.length === 0) {
    return {
      count: 0,
      latest: null,
      avg7d: null,
      avg30d: null,
      min: null,
      max: null,
      weeklyRateLbs: null,
      deltaToGoal: null,
      latestBodyFatPct: null,
    };
  }

  const sortedDesc = [...allEntries].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
  const latest = sortedDesc[0];
  const latestBfEntry = sortedDesc.find((e) => typeof e.bodyFatPct === 'number' && Number.isFinite(e.bodyFatPct));

  const last7 = filterByDateRange(allEntries, '7d', nowMs);
  const last30 = filterByDateRange(allEntries, '30d', nowMs);

  const avg = (list: WeightEntry[]) =>
    list.length > 0
      ? Math.round((list.reduce((s, e) => s + e.weightLbs, 0) / list.length) * 10) / 10
      : null;

  let min = Infinity;
  let max = -Infinity;
  for (const e of allEntries) {
    if (e.weightLbs < min) min = e.weightLbs;
    if (e.weightLbs > max) max = e.weightLbs;
  }

  const rateSource = last30.length >= 2 ? last30 : allEntries;
  const weeklyRateLbs = computeWeeklyWeightRate(rateSource);
  const deltaToGoal =
    goalWeightLbs !== null ? Math.round((latest.weightLbs - goalWeightLbs) * 10) / 10 : null;

  return {
    count: allEntries.length,
    latest,
    avg7d: avg(last7),
    avg30d: avg(last30),
    min,
    max,
    weeklyRateLbs,
    deltaToGoal,
    latestBodyFatPct: latestBfEntry?.bodyFatPct ?? null,
  };
}

export interface TimePoint {
  x: number; // epoch ms
  y: number;
}

/**
 * Time-windowed rolling average (in days) that handles irregular measurement intervals cleanly.
 */
export function computeRollingAverage(points: TimePoint[], windowDays: number): TimePoint[] {
  if (points.length === 0) return [];
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const windowMs = windowDays * 24 * 60 * 60 * 1000;
  const result: TimePoint[] = [];

  let left = 0;
  let sum = 0;

  for (let right = 0; right < sorted.length; right++) {
    sum += sorted[right].y;
    while (sorted[right].x - sorted[left].x > windowMs) {
      sum -= sorted[left].y;
      left += 1;
    }
    const count = right - left + 1;
    result.push({
      x: sorted[right].x,
      y: Math.round((sum / count) * 10) / 10,
    });
  }

  return result;
}

export interface CorrelationStats {
  overlappingWeeks: number;
  pearsonSys: number | null;
  pearsonDia: number | null;
}

function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length < 3 || xs.length !== ys.length) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const den = Math.sqrt(dx2 * dy2);
  if (den === 0) return null;
  return Math.round((num / den) * 100) / 100;
}

function getIsoWeekBucket(ts: string): string {
  const d = new Date(ts);
  const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeWeightBpCorrelation(
  bpEntries: BloodPressureEntry[],
  weightEntries: WeightEntry[]
): CorrelationStats {
  const bpBuckets = new Map<string, { sys: number[]; dia: number[] }>();
  for (const b of bpEntries) {
    const key = getIsoWeekBucket(b.timestamp);
    const cur = bpBuckets.get(key) ?? { sys: [], dia: [] };
    cur.sys.push(b.systolic);
    cur.dia.push(b.diastolic);
    bpBuckets.set(key, cur);
  }

  const wBuckets = new Map<string, number[]>();
  for (const w of weightEntries) {
    const key = getIsoWeekBucket(w.timestamp);
    const cur = wBuckets.get(key) ?? [];
    cur.push(w.weightLbs);
    wBuckets.set(key, cur);
  }

  const weights: number[] = [];
  const syss: number[] = [];
  const dias: number[] = [];

  for (const [week, ws] of wBuckets.entries()) {
    const bp = bpBuckets.get(week);
    if (!bp) continue;
    weights.push(ws.reduce((a, b) => a + b, 0) / ws.length);
    syss.push(bp.sys.reduce((a, b) => a + b, 0) / bp.sys.length);
    dias.push(bp.dia.reduce((a, b) => a + b, 0) / bp.dia.length);
  }

  return {
    overlappingWeeks: weights.length,
    pearsonSys: pearson(weights, syss),
    pearsonDia: pearson(weights, dias),
  };
}
