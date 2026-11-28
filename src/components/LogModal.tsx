import React, { useEffect, useState } from 'react';
import { HeartPulse, Scale, Trash2, X } from 'lucide-react';
import { AHA_CATEGORIES, classifyBp } from '../lib/analytics';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';
import type { BpInput, WeightInput } from '../hooks/useVitals';

export type LogModalMode = 'bp' | 'weight';

interface LogModalProps {
  open: boolean;
  initialMode?: LogModalMode;
  editingBp?: BloodPressureEntry | null;
  editingWeight?: WeightEntry | null;
  availableTags: string[];
  goalWeightLbs: number | null;
  onClose: () => void;
  onSaveBp: (input: BpInput) => Promise<unknown>;
  onDeleteBp: (id: string) => Promise<void>;
  onSaveWeight: (input: WeightInput) => Promise<unknown>;
  onDeleteWeight: (id: string) => Promise<void>;
}

function toLocalDateTimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export const LogModal: React.FC<LogModalProps> = ({
  open,
  initialMode = 'bp',
  editingBp,
  editingWeight,
  availableTags,
  goalWeightLbs,
  onClose,
  onSaveBp,
  onDeleteBp,
  onSaveWeight,
  onDeleteWeight,
}) => {
  const [mode, setMode] = useState<LogModalMode>(initialMode);
  const [dateTime, setDateTime] = useState(toLocalDateTimeInput());

  // BP fields
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [pulse, setPulse] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [bpNotes, setBpNotes] = useState('');

  // Weight fields
  const [weightLbs, setWeightLbs] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [weightNotes, setWeightNotes] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);

    if (editingBp) {
      setMode('bp');
      setDateTime(toLocalDateTimeInput(editingBp.timestamp));
      setSystolic(String(editingBp.systolic));
      setDiastolic(String(editingBp.diastolic));
      setPulse(editingBp.pulse !== null ? String(editingBp.pulse) : '');
      setTags(editingBp.tags ?? []);
      setBpNotes(editingBp.notes ?? '');
      return;
    }

    if (editingWeight) {
      setMode('weight');
      setDateTime(toLocalDateTimeInput(editingWeight.timestamp));
      setWeightLbs(String(editingWeight.weightLbs));
      setBodyFatPct(editingWeight.bodyFatPct !== null ? String(editingWeight.bodyFatPct) : '');
      setWeightNotes(editingWeight.notes ?? '');
      return;
    }

    setMode(initialMode);
    setDateTime(toLocalDateTimeInput());
    setSystolic('');
    setDiastolic('');
    setPulse('');
    setTags([]);
    setBpNotes('');
    setWeightLbs('');
    setBodyFatPct('');
    setWeightNotes('');
  }, [open, initialMode, editingBp, editingWeight]);

  if (!open) return null;

  const isEditing = Boolean(editingBp || editingWeight);
  const sysNum = Number(systolic);
  const diaNum = Number(diastolic);
  const previewCategory =
    systolic && diastolic && sysNum >= 50 && sysNum <= 300 && diaNum >= 30 && diaNum <= 200
      ? AHA_CATEGORIES[classifyBp(sysNum, diaNum)]
      : null;

  const weightNum = Number(weightLbs);
  const goalDiff =
    goalWeightLbs !== null && weightLbs && Number.isFinite(weightNum) && weightNum > 0
      ? Math.round((weightNum - goalWeightLbs) * 10) / 10
      : null;

  const toggleTag = (tag: string) => {
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsedDate = new Date(dateTime);
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Please enter a valid date and time.');
      return;
    }
    const iso = parsedDate.toISOString();

    if (mode === 'bp') {
      if (!systolic || !diastolic || !Number.isFinite(sysNum) || !Number.isFinite(diaNum)) {
        setError('Systolic and Diastolic values are required.');
        return;
      }
      if (sysNum < 50 || sysNum > 300 || diaNum < 30 || diaNum > 200) {
        setError('Enter realistic values (Systolic 50–300, Diastolic 30–200).');
        return;
      }
      const pulseNum = pulse.trim() ? Number(pulse) : null;
      if (pulseNum !== null && (!Number.isFinite(pulseNum) || pulseNum < 25 || pulseNum > 240)) {
        setError('Pulse should be between 25 and 240 bpm.');
        return;
      }
      setSaving(true);
      try {
        await onSaveBp({
          id: editingBp?.id,
          timestamp: iso,
          systolic: sysNum,
          diastolic: diaNum,
          pulse: pulseNum,
          tags,
          notes: bpNotes,
        });
        onClose();
      } finally {
        setSaving(false);
      }
    } else {
      if (!weightLbs || !Number.isFinite(weightNum) || weightNum < 40 || weightNum > 900) {
        setError('Enter a valid weight in pounds (40–900 lbs).');
        return;
      }
      const bfNum = bodyFatPct.trim() ? Number(bodyFatPct) : null;
      if (bfNum !== null && (!Number.isFinite(bfNum) || bfNum < 2 || bfNum > 75)) {
        setError('Body fat % should be between 2 and 75.');
        return;
      }
      setSaving(true);
      try {
        await onSaveWeight({
          id: editingWeight?.id,
          timestamp: iso,
          weightLbs: weightNum,
          bodyFatPct: bfNum,
          notes: weightNotes,
        });
        onClose();
      } finally {
        setSaving(false);
      }
    }
  };

  const handleDelete = async () => {
    if (editingBp) {
      await onDeleteBp(editingBp.id);
      onClose();
    } else if (editingWeight) {
      await onDeleteWeight(editingWeight.id);
      onClose();
    }
  };

  const allDisplayTags = Array.from(new Set([...availableTags, ...tags]));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-2xl sm:p-6 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight">
            {isEditing
              ? mode === 'bp'
                ? 'Edit Blood Pressure'
                : 'Edit Weight'
              : 'Log Reading'}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {!isEditing && (
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('bp');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'bp'
                  ? 'bg-white text-rose-600 shadow-xs dark:bg-slate-900 dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <HeartPulse className="h-4 w-4" />
              Blood Pressure
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('weight');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition ${
                mode === 'weight'
                  ? 'bg-white text-sky-600 shadow-xs dark:bg-slate-900 dark:text-sky-400'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Scale className="h-4 w-4" />
              Weight (lbs)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'bp' ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Systolic *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="120"
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    autoFocus={!isEditing}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-2xl font-bold tracking-tight focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Diastolic *
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    placeholder="78"
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-2xl font-bold tracking-tight focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
                    required
                  />
                </div>
              </div>

              {previewCategory && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs dark:bg-slate-800/70">
                  <span className="text-slate-500 dark:text-slate-400">AHA Category</span>
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${previewCategory.badgeClass}`}>
                    {previewCategory.label}
                  </span>
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Date & Time
                  </label>
                  <button
                    type="button"
                    onClick={() => setDateTime(toLocalDateTimeInput())}
                    className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Set to now
                  </button>
                </div>
                <input
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-rose-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  required
                />
              </div>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Optional Extras
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Pulse (bpm)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      placeholder="e.g. 68"
                      value={pulse}
                      onChange={(e) => setPulse(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-rose-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Context Tags
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {allDisplayTags.map((tag) => {
                        const active = tags.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleTag(tag)}
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                              active
                                ? 'bg-rose-600 text-white shadow-xs'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                            }`}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Notes
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Left arm, rested 5 min, after coffee..."
                      value={bpNotes}
                      onChange={(e) => setBpNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-rose-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Weight (lbs) *
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  placeholder="185.4"
                  value={weightLbs}
                  onChange={(e) => setWeightLbs(e.target.value)}
                  autoFocus={!isEditing}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-2xl font-bold tracking-tight focus:border-sky-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
                  required
                />
              </div>

              {goalDiff !== null && (
                <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs dark:bg-slate-800/70">
                  <span className="text-slate-500 dark:text-slate-400">
                    vs. Goal ({goalWeightLbs} lbs)
                  </span>
                  <span className="font-semibold text-sky-600 dark:text-sky-400">
                    {goalDiff > 0 ? `+${goalDiff} lbs` : `${goalDiff} lbs`}
                  </span>
                </div>
              )}

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Date & Time
                  </label>
                  <button
                    type="button"
                    onClick={() => setDateTime(toLocalDateTimeInput())}
                    className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                  >
                    Set to now
                  </button>
                </div>
                <input
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  required
                />
              </div>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Optional Extras
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Body Fat %
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      placeholder="e.g. 21.5"
                      value={bodyFatPct}
                      onChange={(e) => setBodyFatPct(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      Notes
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Morning fasted weigh-in..."
                      value={weightNotes}
                      onChange={(e) => setWeightNotes(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2">
            {isEditing && (
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-200 px-3.5 py-3 text-sm font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10"
              >
                <Trash2 className="h-4 w-4" />
                Delete
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className={`flex-1 rounded-xl py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:opacity-60 ${
                mode === 'bp'
                  ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/25'
                  : 'bg-sky-600 hover:bg-sky-700 shadow-sky-600/25'
              }`}
            >
              {saving ? 'Saving…' : isEditing ? 'Save Changes' : mode === 'bp' ? 'Save Blood Pressure' : 'Save Weight'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
