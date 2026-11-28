import Papa from 'papaparse';
import { createId } from '../db/db';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
}

export function parseCsvText(text: string): ParsedCsv {
  const result = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().replace(/^\uFEFF/, ''),
  });
  const headers = result.meta.fields ?? [];
  return { headers, rows: result.data };
}

export function parseFlexibleTimestamp(raw: string): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  // Handle date-only YYYY-MM-DD cleanly at local noon so timezone offsets don't shift the day
  const isoDateOnly = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
  if (isoDateOnly) {
    const [, y, m, d] = isoDateOnly;
    const dt = new Date(Number(y), Number(m) - 1, Number(d), 8, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  // Handle US MM/DD/YYYY with optional time (typical Google Forms & MyFitnessPal format)
  const usMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(
    trimmed
  );
  if (usMatch) {
    const [, mStr, dStr, yStr, hStr, minStr, secStr, ampm] = usMatch;
    let year = Number(yStr);
    if (year < 100) year += 2000;
    let hour = hStr ? Number(hStr) : 8;
    const min = minStr ? Number(minStr) : 0;
    const sec = secStr ? Number(secStr) : 0;
    if (ampm) {
      const upper = ampm.toUpperCase();
      if (upper === 'PM' && hour < 12) hour += 12;
      if (upper === 'AM' && hour === 12) hour = 0;
    }
    const dt = new Date(year, Number(mStr) - 1, Number(dStr), hour, min, sec);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

export interface BpColumnMapping {
  timestamp: string;
  systolic: string;
  diastolic: string;
  combinedBp?: string; // optional "120/80" single column
  pulse?: string;
  tags?: string;
  notes?: string;
}

export interface WeightColumnMapping {
  timestamp: string;
  weightLbs: string;
  bodyFatPct?: string;
  notes?: string;
}

function findHeader(headers: string[], patterns: RegExp[]): string {
  for (const p of patterns) {
    const match = headers.find((h) => p.test(h));
    if (match) return match;
  }
  return '';
}

export function guessBpMapping(headers: string[]): BpColumnMapping {
  return {
    timestamp: findHeader(headers, [/^timestamp$/i, /date.*time/i, /^date$/i, /recorded/i, /time/i]),
    systolic: findHeader(headers, [/systolic/i, /^sys$/i, /top\s*number/i, /upper/i]),
    diastolic: findHeader(headers, [/diastolic/i, /^dia$/i, /bottom\s*number/i, /lower/i]),
    combinedBp: findHeader(headers, [/^bp$/i, /blood\s*pressure/i, /reading/i]),
    pulse: findHeader(headers, [/pulse/i, /heart\s*rate/i, /^hr$/i, /bpm/i]),
    tags: findHeader(headers, [/tag/i, /context/i, /label/i, /period/i]),
    notes: findHeader(headers, [/note/i, /comment/i, /memo/i, /remark/i]),
  };
}

export function guessWeightMapping(headers: string[]): WeightColumnMapping {
  return {
    timestamp: findHeader(headers, [/^date$/i, /^timestamp$/i, /recorded/i, /time/i]),
    weightLbs: findHeader(headers, [/^weight/i, /lbs/i, /pounds/i, /mass/i]),
    bodyFatPct: findHeader(headers, [/body\s*fat/i, /fat\s*%/i, /^bf/i]),
    notes: findHeader(headers, [/note/i, /comment/i, /memo/i]),
  };
}

export interface ImportPreview<T> {
  valid: T[];
  duplicates: T[];
  invalidCount: number;
}

function parseNumeric(val: string | undefined): number | null {
  if (!val) return null;
  const cleaned = val.replace(/[^0-9.-]/g, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function buildBpImportPreview(
  rows: Record<string, string>[],
  mapping: BpColumnMapping,
  existing: BloodPressureEntry[]
): ImportPreview<BloodPressureEntry> {
  const valid: BloodPressureEntry[] = [];
  const duplicates: BloodPressureEntry[] = [];
  let invalidCount = 0;
  const nowIso = new Date().toISOString();

  const existingActive = existing.filter((e) => !e.deleted);

  for (const row of rows) {
    const ts = parseFlexibleTimestamp(row[mapping.timestamp] ?? '');
    let sys = mapping.systolic ? parseNumeric(row[mapping.systolic]) : null;
    let dia = mapping.diastolic ? parseNumeric(row[mapping.diastolic]) : null;

    if ((sys === null || dia === null) && mapping.combinedBp && row[mapping.combinedBp]) {
      const m = /(\d{2,3})\s*[/\\-]\s*(\d{2,3})/.exec(row[mapping.combinedBp]);
      if (m) {
        sys = Number(m[1]);
        dia = Number(m[2]);
      }
    }

    if (!ts || sys === null || dia === null || sys < 50 || sys > 300 || dia < 30 || dia > 200) {
      invalidCount += 1;
      continue;
    }

    const pulseVal = mapping.pulse ? parseNumeric(row[mapping.pulse]) : null;
    const rawTags = mapping.tags ? row[mapping.tags] ?? '' : '';
    const tags = rawTags
      .split(/[,;|]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const notes = mapping.notes ? (row[mapping.notes] ?? '').trim() : '';

    const entry: BloodPressureEntry = {
      id: createId(),
      timestamp: ts,
      systolic: Math.round(sys),
      diastolic: Math.round(dia),
      pulse: pulseVal !== null && pulseVal >= 25 && pulseVal <= 240 ? Math.round(pulseVal) : null,
      tags,
      notes,
      updatedAt: nowIso,
      deleted: false,
      synced: false,
    };

    const tsMs = new Date(ts).getTime();
    const isDup =
      existingActive.some(
        (e) =>
          Math.abs(new Date(e.timestamp).getTime() - tsMs) <= 2 * 60 * 1000 &&
          e.systolic === entry.systolic &&
          e.diastolic === entry.diastolic
      ) ||
      valid.some(
        (e) =>
          Math.abs(new Date(e.timestamp).getTime() - tsMs) <= 2 * 60 * 1000 &&
          e.systolic === entry.systolic &&
          e.diastolic === entry.diastolic
      );

    if (isDup) duplicates.push(entry);
    else valid.push(entry);
  }

  return { valid, duplicates, invalidCount };
}

export function buildWeightImportPreview(
  rows: Record<string, string>[],
  mapping: WeightColumnMapping,
  existing: WeightEntry[]
): ImportPreview<WeightEntry> {
  const valid: WeightEntry[] = [];
  const duplicates: WeightEntry[] = [];
  let invalidCount = 0;
  const nowIso = new Date().toISOString();

  const existingActive = existing.filter((e) => !e.deleted);

  for (const row of rows) {
    const ts = parseFlexibleTimestamp(row[mapping.timestamp] ?? '');
    const weight = mapping.weightLbs ? parseNumeric(row[mapping.weightLbs]) : null;
    if (!ts || weight === null || weight < 40 || weight > 900) {
      invalidCount += 1;
      continue;
    }

    const bf = mapping.bodyFatPct ? parseNumeric(row[mapping.bodyFatPct]) : null;
    const notes = mapping.notes ? (row[mapping.notes] ?? '').trim() : '';

    const entry: WeightEntry = {
      id: createId(),
      timestamp: ts,
      weightLbs: Math.round(weight * 10) / 10,
      bodyFatPct: bf !== null && bf >= 2 && bf <= 75 ? Math.round(bf * 10) / 10 : null,
      notes,
      updatedAt: nowIso,
      deleted: false,
      synced: false,
    };

    const dayKey = new Date(ts).toISOString().slice(0, 10);
    const isDup =
      existingActive.some(
        (e) =>
          new Date(e.timestamp).toISOString().slice(0, 10) === dayKey &&
          Math.abs(e.weightLbs - entry.weightLbs) < 0.05
      ) ||
      valid.some(
        (e) =>
          new Date(e.timestamp).toISOString().slice(0, 10) === dayKey &&
          Math.abs(e.weightLbs - entry.weightLbs) < 0.05
      );

    if (isDup) duplicates.push(entry);
    else valid.push(entry);
  }

  return { valid, duplicates, invalidCount };
}

/**
 * Neutralizes spreadsheet formula prefixes (=, +, -, @, tab, CR) so exported CSV cells
 * are never evaluated as formulas when opened in Excel or Google Sheets.
 */
export function sanitizeSpreadsheetCell(value: string): string {
  return /^[\t\r ]*[=+\-@]|^[\t\r]/.test(value) ? `'${value}` : value;
}

export function exportBpToCsv(entries: BloodPressureEntry[]): string {
  return Papa.unparse(
    entries
      .filter((e) => !e.deleted)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .map((e) => ({
        Timestamp: e.timestamp,
        Systolic: e.systolic,
        Diastolic: e.diastolic,
        Pulse: e.pulse ?? '',
        Tags: sanitizeSpreadsheetCell(e.tags.join(', ')),
        Notes: sanitizeSpreadsheetCell(e.notes),
      }))
  );
}

export function exportWeightToCsv(entries: WeightEntry[]): string {
  return Papa.unparse(
    entries
      .filter((e) => !e.deleted)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .map((e) => ({
        Timestamp: e.timestamp,
        Weight_lbs: e.weightLbs,
        BodyFat_pct: e.bodyFatPct ?? '',
        Notes: sanitizeSpreadsheetCell(e.notes),
      }))
  );
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
