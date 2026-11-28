import React, { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { HeartPulse, Pencil, Scale, Search, Trash2, Upload } from 'lucide-react';
import { AHA_CATEGORIES, AHA_ORDER, classifyBp } from '../lib/analytics';
import type { AhaCategory, BloodPressureEntry, WeightEntry } from '../types/vitals';

interface HistoryViewProps {
  bpEntries: BloodPressureEntry[];
  weightEntries: WeightEntry[];
  availableTags: string[];
  onEditBp: (entry: BloodPressureEntry) => void;
  onDeleteBp: (id: string) => Promise<void>;
  onEditWeight: (entry: WeightEntry) => void;
  onDeleteWeight: (id: string) => Promise<void>;
  onOpenImport: () => void;
}

type HistoryFilter = 'all' | 'bp' | 'weight';

export const HistoryView: React.FC<HistoryViewProps> = ({
  bpEntries,
  weightEntries,
  availableTags,
  onEditBp,
  onDeleteBp,
  onEditWeight,
  onDeleteWeight,
  onOpenImport,
}) => {
  const [kindFilter, setKindFilter] = useState<HistoryFilter>('all');
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [zoneFilter, setZoneFilter] = useState<AhaCategory | ''>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: (
      | { kind: 'bp'; id: string; timestamp: string; bp: BloodPressureEntry }
      | { kind: 'weight'; id: string; timestamp: string; weight: WeightEntry }
    )[] = [];

    if (kindFilter === 'all' || kindFilter === 'bp') {
      for (const bp of bpEntries) {
        if (tagFilter && !bp.tags.includes(tagFilter)) continue;
        if (zoneFilter && classifyBp(bp.systolic, bp.diastolic) !== zoneFilter) continue;
        if (q) {
          const hay = `${bp.systolic}/${bp.diastolic} ${bp.pulse ?? ''} ${bp.tags.join(' ')} ${bp.notes} ${format(
            new Date(bp.timestamp),
            'MMM d yyyy h:mm a'
          )}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ kind: 'bp', id: `bp-${bp.id}`, timestamp: bp.timestamp, bp });
      }
    }

    if ((kindFilter === 'all' || kindFilter === 'weight') && !tagFilter && !zoneFilter) {
      for (const w of weightEntries) {
        if (q) {
          const hay = `${w.weightLbs} lbs ${w.bodyFatPct ?? ''} ${w.notes} ${format(
            new Date(w.timestamp),
            'MMM d yyyy h:mm a'
          )}`.toLowerCase();
          if (!hay.includes(q)) continue;
        }
        list.push({ kind: 'weight', id: `w-${w.id}`, timestamp: w.timestamp, weight: w });
      }
    }

    return list.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [bpEntries, weightEntries, kindFilter, search, tagFilter, zoneFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">History</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {items.length} matching entr{items.length === 1 ? 'y' : 'ies'}
          </p>
        </div>
        <button
          onClick={onOpenImport}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Upload className="h-3.5 w-3.5" />
          Import CSV
        </button>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 sm:w-64">
            {(
              [
                ['all', 'All'],
                ['bp', 'BP'],
                ['weight', 'Weight'],
              ] as [HistoryFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setKindFilter(k)}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  kindFilter === k
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes, tags, numbers, dates…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-rose-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        {kindFilter !== 'weight' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All Tags</option>
              {availableTags.map((t) => (
                <option key={t} value={t}>
                  Tag: {t}
                </option>
              ))}
            </select>

            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as AhaCategory | '')}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="">All AHA Zones</option>
              {AHA_ORDER.map((z) => (
                <option key={z} value={z}>
                  Zone: {AHA_CATEGORIES[z].label}
                </option>
              ))}
            </select>

            {(tagFilter || zoneFilter || search) && (
              <button
                onClick={() => {
                  setTagFilter('');
                  setZoneFilter('');
                  setSearch('');
                }}
                className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400 ml-1"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Entry List */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        {items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No entries match your filters.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => {
              const isConfirming = confirmDeleteId === item.id;
              if (item.kind === 'bp') {
                const e = item.bp;
                const cat = AHA_CATEGORIES[classifyBp(e.systolic, e.diastolic)];
                return (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                        <HeartPulse className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-bold">
                            {e.systolic}/{e.diastolic}
                            <span className="ml-0.5 text-xs font-normal text-slate-400">mmHg</span>
                          </span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}>
                            {cat.shortLabel}
                          </span>
                          {e.pulse !== null && (
                            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                              {e.pulse} bpm
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {format(new Date(e.timestamp), 'EEE, MMM d, yyyy • h:mm a')}
                        </div>
                        {e.tags.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {e.tags.map((t) => (
                              <span
                                key={t}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                        {e.notes && (
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{e.notes}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        onClick={() => onEditBp(e)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        aria-label="Edit"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {isConfirming ? (
                        <button
                          onClick={async () => {
                            await onDeleteBp(e.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                          aria-label="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const w = item.weight;
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-3 px-4 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                      <Scale className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold">
                          {w.weightLbs.toFixed(1)}
                          <span className="ml-0.5 text-xs font-normal text-slate-400">lbs</span>
                        </span>
                        {w.bodyFatPct !== null && (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                            {w.bodyFatPct.toFixed(1)}% BF
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {format(new Date(w.timestamp), 'EEE, MMM d, yyyy • h:mm a')}
                      </div>
                      {w.notes && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{w.notes}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => onEditWeight(w)}
                      className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      aria-label="Edit"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    {isConfirming ? (
                      <button
                        onClick={async () => {
                          await onDeleteWeight(w.id);
                          setConfirmDeleteId(null);
                        }}
                        className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                        aria-label="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
