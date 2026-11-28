import { describe, expect, it } from 'vitest';
import {
  classifyBp,
  computeBpSummary,
  computeRollingAverage,
  computeTagBreakdown,
  computeTimeOfDayBreakdown,
  computeWeightBpCorrelation,
  computeWeightSummary,
} from '../analytics';
import {
  buildBpImportPreview,
  buildWeightImportPreview,
  exportBpToCsv,
  exportWeightToCsv,
  guessBpMapping,
  guessWeightMapping,
  parseCsvText,
  sanitizeSpreadsheetCell,
} from '../csv';
import {
  decodePairingCode,
  encodePairingCode,
  generateRandomSyncKey,
  isValidAppsScriptUrl,
  validateSyncConfig,
} from '../pairing';
import { mergeRecordLww } from '../sync';
import type { BloodPressureEntry, WeightEntry } from '../../types/vitals';

describe('AHA Blood Pressure classification', () => {
  it('classifies all five AHA/ACC zones accurately', () => {
    expect(classifyBp(118, 76)).toBe('normal');
    expect(classifyBp(124, 78)).toBe('elevated');
    expect(classifyBp(125, 82)).toBe('stage1');
    expect(classifyBp(135, 76)).toBe('stage1');
    expect(classifyBp(142, 79)).toBe('stage2');
    expect(classifyBp(128, 92)).toBe('stage2');
    expect(classifyBp(185, 110)).toBe('crisis');
    expect(classifyBp(160, 125)).toBe('crisis');
  });
});

describe('Analytics summaries, AM/PM, tags, weight trend, and rolling average', () => {
  const sampleBp: BloodPressureEntry[] = [
    {
      id: '1',
      timestamp: '2026-11-01T08:00:00.000Z',
      systolic: 118,
      diastolic: 76,
      pulse: 64,
      tags: ['Morning', 'Meds Taken'],
      notes: '',
      updatedAt: '2026-11-01T08:00:00.000Z',
    },
    {
      id: '2',
      timestamp: '2026-11-02T20:00:00.000Z',
      systolic: 136,
      diastolic: 86,
      pulse: 74,
      tags: ['Evening', 'Caffeine'],
      notes: '',
      updatedAt: '2026-11-02T20:00:00.000Z',
    },
    {
      id: '3',
      timestamp: '2026-11-03T08:00:00.000Z',
      systolic: 122,
      diastolic: 78,
      pulse: null,
      tags: ['Morning'],
      notes: '',
      updatedAt: '2026-11-03T08:00:00.000Z',
    },
  ];

  it('computes BP summary and zone percentages', () => {
    const s = computeBpSummary(sampleBp);
    expect(s.count).toBe(3);
    expect(s.avgSys).toBe(125);
    expect(s.avgDia).toBe(80);
    expect(s.avgPulse).toBe(69);
    expect(s.zoneCounts.normal).toBe(1);
    expect(s.zoneCounts.elevated).toBe(1);
    expect(s.zoneCounts.stage1).toBe(1);
  });

  it('separates morning and evening via explicit tags', () => {
    const tod = computeTimeOfDayBreakdown(sampleBp);
    expect(tod.morning.count).toBe(2);
    expect(tod.morning.avgSys).toBe(120);
    expect(tod.evening.count).toBe(1);
    expect(tod.evening.avgSys).toBe(136);
  });

  it('computes tag deltas vs entries without tag', () => {
    const tags = computeTagBreakdown(sampleBp);
    const caffeine = tags.find((t) => t.tag === 'Caffeine');
    expect(caffeine).toBeDefined();
    expect(caffeine!.avgSys).toBe(136);
    expect(caffeine!.deltaSysVsWithout).toBe(16); // 136 vs avg(118,122)=120
  });

  it('computes weekly weight rate and goal delta', () => {
    const now = new Date('2026-11-22T12:00:00.000Z').getTime();
    const weights: WeightEntry[] = [
      { id: 'w1', timestamp: '2026-11-01T12:00:00.000Z', weightLbs: 193, bodyFatPct: 24, notes: '', updatedAt: '' },
      { id: 'w2', timestamp: '2026-11-08T12:00:00.000Z', weightLbs: 192, bodyFatPct: null, notes: '', updatedAt: '' },
      { id: 'w3', timestamp: '2026-11-15T12:00:00.000Z', weightLbs: 191, bodyFatPct: 23.2, notes: '', updatedAt: '' },
      { id: 'w4', timestamp: '2026-11-22T12:00:00.000Z', weightLbs: 190, bodyFatPct: null, notes: '', updatedAt: '' },
    ];
    const summary = computeWeightSummary(weights, 185, now);
    expect(summary.weeklyRateLbs).toBe(-1);
    expect(summary.deltaToGoal).toBe(5);
    expect(summary.latestBodyFatPct).toBe(23.2);
  });

  it('computes time-windowed rolling average and weekly correlation', () => {
    const day = 24 * 60 * 60 * 1000;
    const pts = [
      { x: 0, y: 120 },
      { x: 2 * day, y: 130 },
      { x: 10 * day, y: 140 },
    ];
    const roll = computeRollingAverage(pts, 7);
    expect(roll[0].y).toBe(120);
    expect(roll[1].y).toBe(125);
    expect(roll[2].y).toBe(140); // outside 7d window from day 2

    const bpCorr: BloodPressureEntry[] = [
      { id: 'c1', timestamp: '2026-10-05T12:00:00Z', systolic: 140, diastolic: 90, pulse: null, tags: [], notes: '', updatedAt: '' },
      { id: 'c2', timestamp: '2026-10-12T12:00:00Z', systolic: 135, diastolic: 86, pulse: null, tags: [], notes: '', updatedAt: '' },
      { id: 'c3', timestamp: '2026-10-19T12:00:00Z', systolic: 130, diastolic: 82, pulse: null, tags: [], notes: '', updatedAt: '' },
      { id: 'c4', timestamp: '2026-10-26T12:00:00Z', systolic: 125, diastolic: 78, pulse: null, tags: [], notes: '', updatedAt: '' },
    ];
    const wCorr: WeightEntry[] = [
      { id: 'wc1', timestamp: '2026-10-05T12:00:00Z', weightLbs: 200, bodyFatPct: null, notes: '', updatedAt: '' },
      { id: 'wc2', timestamp: '2026-10-12T12:00:00Z', weightLbs: 196, bodyFatPct: null, notes: '', updatedAt: '' },
      { id: 'wc3', timestamp: '2026-10-19T12:00:00Z', weightLbs: 192, bodyFatPct: null, notes: '', updatedAt: '' },
      { id: 'wc4', timestamp: '2026-10-26T12:00:00Z', weightLbs: 188, bodyFatPct: null, notes: '', updatedAt: '' },
    ];
    const corr = computeWeightBpCorrelation(bpCorr, wCorr);
    expect(corr.overlappingWeeks).toBe(4);
    expect(corr.pearsonSys).toBe(1);
    expect(corr.pearsonDia).toBe(1);
  });
});

describe('CSV import auto-mapping and deduplication', () => {
  it('parses Google Form BP CSV and skips duplicates', () => {
    const csvText = `Timestamp,Systolic,Diastolic,Pulse,Notes
11/01/2026 8:15:00 AM,122,78,66,After waking up
11/01/2026 8:15:00 AM,122,78,66,Duplicate row
11/02/2026 7:30:00 PM,134,84,72,Evening`;
    const parsed = parseCsvText(csvText);
    const map = guessBpMapping(parsed.headers);
    const preview = buildBpImportPreview(parsed.rows, map, []);
    expect(preview.valid.length).toBe(2);
    expect(preview.duplicates.length).toBe(1);
    expect(preview.invalidCount).toBe(0);
  });

  it('parses MyFitnessPal weight CSV and skips existing entries', () => {
    const csvText = `Date,Weight,Body Fat %,Notes
2026-11-01,188.4,22.1,Morning
2026-11-02,187.8,,`;
    const parsed = parseCsvText(csvText);
    const map = guessWeightMapping(parsed.headers);
    const existing: WeightEntry[] = [
      {
        id: 'e1',
        timestamp: '2026-11-01T12:00:00.000Z',
        weightLbs: 188.4,
        bodyFatPct: 22.1,
        notes: '',
        updatedAt: '2026-11-01T12:00:00.000Z',
      },
    ];
    const preview = buildWeightImportPreview(parsed.rows, map, existing);
    expect(preview.valid.length).toBe(1);
    expect(preview.duplicates.length).toBe(1);
    expect(preview.valid[0].weightLbs).toBe(187.8);
  });
});

describe('Pairing codec, URL/key validation, and Last-Write-Wins sync merge', () => {
  it('round-trips pairing payloads from raw codes and full hash URLs', () => {
    const payload = {
      syncUrl: 'https://script.google.com/macros/s/AKfycbxTestDeployment123/exec',
      syncKey: '0123456789abcdef0123456789abcdef0123456789abcdef',
    };
    const code = encodePairingCode(payload);
    expect(decodePairingCode(code)).toEqual(payload);
    expect(decodePairingCode(`https://user.github.io/vitals/#pair=${code}`)).toEqual(payload);
  });

  it('rejects non-Apps-Script URLs and short keys in validation and pairing', () => {
    expect(isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbxTest_123/exec')).toBe(true);
    expect(isValidAppsScriptUrl('https://script.google.com/macros/u/0/s/AKfycbxTest_123/exec')).toBe(true);
    expect(isValidAppsScriptUrl('http://script.google.com/macros/s/AKfycbxTest/exec')).toBe(false);
    expect(isValidAppsScriptUrl('https://evil.example.com/macros/s/AKfycbxTest/exec')).toBe(false);
    expect(isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbxTest/exec?foo=bar')).toBe(false);
    expect(isValidAppsScriptUrl('https://script.google.com/macros/s/AKfycbxTest/dev')).toBe(false);

    expect(validateSyncConfig('https://script.google.com/macros/s/AKfycbxTest/exec', 'too-short').ok).toBe(false);
    expect(validateSyncConfig('https://evil.example.com/exec', 'a'.repeat(32)).ok).toBe(false);
    expect(validateSyncConfig('https://script.google.com/macros/s/AKfycbxTest/exec', 'a'.repeat(32)).ok).toBe(true);

    const evilUrlCode = encodePairingCode({
      syncUrl: 'https://evil.example.com/steal',
      syncKey: 'a'.repeat(48),
    });
    expect(decodePairingCode(evilUrlCode)).toBeNull();

    const shortKeyCode = encodePairingCode({
      syncUrl: 'https://script.google.com/macros/s/AKfycbxTest/exec',
      syncKey: 'short-key',
    });
    expect(decodePairingCode(shortKeyCode)).toBeNull();
  });

  it('generates 48-char cryptographic keys and fails closed without crypto', () => {
    const key = generateRandomSyncKey();
    expect(key).toMatch(/^[0-9a-f]{48}$/);

    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
    try {
      expect(() => generateRandomSyncKey()).toThrow();
    } finally {
      Object.defineProperty(globalThis, 'crypto', { value: originalCrypto, configurable: true });
    }
  });

  it('neutralizes spreadsheet formula injection in cells and CSV exports', () => {
    expect(sanitizeSpreadsheetCell('=IMAGE("https://evil.example")')).toBe('\'=IMAGE("https://evil.example")');
    expect(sanitizeSpreadsheetCell('  +cmd|calc')).toBe('\'  +cmd|calc');
    expect(sanitizeSpreadsheetCell('-120/80')).toBe('\'-120/80');
    expect(sanitizeSpreadsheetCell('@SUM(A1:A2)')).toBe('\'@SUM(A1:A2)');
    expect(sanitizeSpreadsheetCell('Normal morning note')).toBe('Normal morning note');

    const bpCsv = exportBpToCsv([
      {
        id: '1',
        timestamp: '2026-11-01T08:00:00.000Z',
        systolic: 120,
        diastolic: 78,
        pulse: 65,
        tags: ['=EvilTag'],
        notes: '=HYPERLINK("https://evil.example","Click")',
        updatedAt: '2026-11-01T08:00:00.000Z',
      },
    ]);
    expect(bpCsv).toContain("'=EvilTag");
    expect(bpCsv).toContain("'=HYPERLINK");

    const weightCsv = exportWeightToCsv([
      {
        id: 'w1',
        timestamp: '2026-11-01T08:00:00.000Z',
        weightLbs: 180.5,
        bodyFatPct: null,
        notes: '+1+1',
        updatedAt: '2026-11-01T08:00:00.000Z',
      },
    ]);
    expect(weightCsv).toContain("'+1+1");
  });

  it('selects newer record in LWW merge', () => {
    const local = { id: 'a', updatedAt: '2026-11-01T10:00:00Z', val: 1 };
    const newerRemote = { id: 'a', updatedAt: '2026-11-01T11:00:00Z', val: 2 };
    const olderRemote = { id: 'a', updatedAt: '2026-11-01T09:00:00Z', val: 3 };

    expect(mergeRecordLww(local, newerRemote)).toEqual({ winner: newerRemote, changedLocal: true });
    expect(mergeRecordLww(local, olderRemote)).toEqual({ winner: local, changedLocal: false });
  });
});
