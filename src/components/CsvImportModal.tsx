import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { CheckCircle2, FileSpreadsheet, HeartPulse, Scale, Upload, X } from 'lucide-react';
import {
  buildBpImportPreview,
  buildWeightImportPreview,
  guessBpMapping,
  guessWeightMapping,
  parseCsvText,
  type BpColumnMapping,
  type ParsedCsv,
  type WeightColumnMapping,
} from '../lib/csv';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';

interface CsvImportModalProps {
  open: boolean;
  existingBp: BloodPressureEntry[];
  existingWeight: WeightEntry[];
  onClose: () => void;
  onImportBp: (entries: BloodPressureEntry[]) => Promise<void>;
  onImportWeight: (entries: WeightEntry[]) => Promise<void>;
}

type ImportKind = 'bp' | 'weight';

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  existingBp,
  existingWeight,
  onClose,
  onImportBp,
  onImportWeight,
}) => {
  const [kind, setKind] = useState<ImportKind>('bp');
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [fileName, setFileName] = useState('');
  const [bpMap, setBpMap] = useState<BpColumnMapping>({
    timestamp: '',
    systolic: '',
    diastolic: '',
    combinedBp: '',
    pulse: '',
    tags: '',
    notes: '',
  });
  const [weightMap, setWeightMap] = useState<WeightColumnMapping>({
    timestamp: '',
    weightLbs: '',
    bodyFatPct: '',
    notes: '',
  });
  const [importing, setImporting] = useState(false);

  const bpPreview = useMemo(() => {
    if (!parsed || kind !== 'bp') return null;
    return buildBpImportPreview(parsed.rows, bpMap, existingBp);
  }, [parsed, kind, bpMap, existingBp]);

  const weightPreview = useMemo(() => {
    if (!parsed || kind !== 'weight') return null;
    return buildWeightImportPreview(parsed.rows, weightMap, existingWeight);
  }, [parsed, kind, weightMap, existingWeight]);

  if (!open) return null;

  const handleCsvLoaded = (text: string, name: string) => {
    const csv = parseCsvText(text);
    setParsed(csv);
    setFileName(name);

    const guessedBp = guessBpMapping(csv.headers);
    const guessedWeight = guessWeightMapping(csv.headers);
    setBpMap(guessedBp);
    setWeightMap(guessedWeight);

    // Auto-select Weight if headers strongly look like MyFitnessPal / Weight CSV
    const looksLikeBp = Boolean(guessedBp.systolic || guessedBp.diastolic || guessedBp.combinedBp);
    const looksLikeWeight = Boolean(guessedWeight.weightLbs);
    if (looksLikeWeight && !looksLikeBp) {
      setKind('weight');
    } else if (looksLikeBp && !looksLikeWeight) {
      setKind('bp');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleCsvLoaded(reader.result, file.name);
      }
    };
    reader.readAsText(file);
  };

  const handleCommitImport = async () => {
    setImporting(true);
    try {
      if (kind === 'bp' && bpPreview && bpPreview.valid.length > 0) {
        await onImportBp(bpPreview.valid);
      } else if (kind === 'weight' && weightPreview && weightPreview.valid.length > 0) {
        await onImportWeight(weightPreview.valid);
      }
      setParsed(null);
      setFileName('');
      onClose();
    } finally {
      setImporting(false);
    }
  };

  const validCount = kind === 'bp' ? bpPreview?.valid.length ?? 0 : weightPreview?.valid.length ?? 0;
  const dupCount = kind === 'bp' ? bpPreview?.duplicates.length ?? 0 : weightPreview?.duplicates.length ?? 0;
  const invalidCount = kind === 'bp' ? bpPreview?.invalidCount ?? 0 : weightPreview?.invalidCount ?? 0;

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <FileSpreadsheet className="h-5 w-5 text-rose-500" />
              Import CSV History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Supports MyFitnessPal weight exports & Google Forms / Google Sheets BP exports
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Data Type Toggle */}
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setKind('bp')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
              kind === 'bp'
                ? 'bg-white text-rose-600 shadow-xs dark:bg-slate-900 dark:text-rose-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <HeartPulse className="h-4 w-4" />
            Blood Pressure (Google Sheet)
          </button>
          <button
            type="button"
            onClick={() => setKind('weight')}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition ${
              kind === 'weight'
                ? 'bg-white text-sky-600 shadow-xs dark:bg-slate-900 dark:text-sky-400'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Scale className="h-4 w-4" />
            Weight (MyFitnessPal / CSV)
          </button>
        </div>

        {/* File Picker */}
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center transition hover:border-rose-400 dark:border-slate-700 dark:bg-slate-800/50">
          <Upload className="h-6 w-6 text-slate-400" />
          <span className="mt-2 text-sm font-semibold">
            {fileName ? `Loaded: ${fileName}` : 'Choose a .csv file to upload'}
          </span>
          <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            In Google Sheets: File → Download → CSV • In MyFitnessPal: Reports → Export Data
          </span>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="hidden" />
        </label>

        {parsed && (
          <div className="mt-5 space-y-4">
            {/* Column Mapping */}
            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Column Mapping ({parsed.rows.length} rows detected)
              </div>

              {kind === 'bp' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['timestamp', 'Date / Timestamp *'],
                      ['systolic', 'Systolic'],
                      ['diastolic', 'Diastolic'],
                      ['combinedBp', 'OR Combined BP (e.g. 120/80)'],
                      ['pulse', 'Pulse (optional)'],
                      ['tags', 'Tags (optional)'],
                      ['notes', 'Notes (optional)'],
                    ] as [keyof BpColumnMapping, string][]
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        {label}
                      </label>
                      <select
                        value={bpMap[field] ?? ''}
                        onChange={(e) => setBpMap((prev) => ({ ...prev, [field]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="">— Not mapped —</option>
                        {parsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(
                    [
                      ['timestamp', 'Date / Timestamp *'],
                      ['weightLbs', 'Weight (lbs) *'],
                      ['bodyFatPct', 'Body Fat % (optional)'],
                      ['notes', 'Notes (optional)'],
                    ] as [keyof WeightColumnMapping, string][]
                  ).map(([field, label]) => (
                    <div key={field}>
                      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                        {label}
                      </label>
                      <select
                        value={weightMap[field] ?? ''}
                        onChange={(e) =>
                          setWeightMap((prev) => ({ ...prev, [field]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="">— Not mapped —</option>
                        {parsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Duplicate & Validation Summary */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/15">
                <div className="text-lg font-bold text-emerald-700 dark:text-emerald-300">
                  {validCount}
                </div>
                <div className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80">
                  New to import
                </div>
              </div>
              <div className="rounded-xl bg-amber-50 p-3 dark:bg-amber-500/15">
                <div className="text-lg font-bold text-amber-700 dark:text-amber-300">{dupCount}</div>
                <div className="text-[11px] font-medium text-amber-700/80 dark:text-amber-300/80">
                  Duplicates skipped
                </div>
              </div>
              <div className="rounded-xl bg-slate-100 p-3 dark:bg-slate-800">
                <div className="text-lg font-bold text-slate-700 dark:text-slate-300">
                  {invalidCount}
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Invalid / blank
                </div>
              </div>
            </div>

            {/* Sample Preview Rows */}
            {validCount > 0 && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Preview (first 5 new rows)
                </div>
                <div className="space-y-1.5 text-xs">
                  {kind === 'bp'
                    ? bpPreview!.valid.slice(0, 5).map((e) => (
                        <div key={e.id} className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">
                            {format(new Date(e.timestamp), 'MMM d, yyyy h:mm a')}
                          </span>
                          <span className="font-bold">
                            {e.systolic}/{e.diastolic} mmHg
                            {e.pulse !== null ? ` • ${e.pulse} bpm` : ''}
                          </span>
                        </div>
                      ))
                    : weightPreview!.valid.slice(0, 5).map((e) => (
                        <div key={e.id} className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">
                            {format(new Date(e.timestamp), 'MMM d, yyyy')}
                          </span>
                          <span className="font-bold">
                            {e.weightLbs.toFixed(1)} lbs
                            {e.bodyFatPct !== null ? ` • ${e.bodyFatPct.toFixed(1)}% BF` : ''}
                          </span>
                        </div>
                      ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={validCount === 0 || importing}
                onClick={handleCommitImport}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {importing ? 'Importing…' : `Import ${validCount} Record${validCount === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
