import React, { useMemo } from 'react';
import { Line } from 'react-chartjs-2';
import { format } from 'date-fns';
import {
  ArrowRight,
  HeartPulse,
  Plus,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import '../lib/chartSetup';
import {
  AHA_CATEGORIES,
  AHA_ORDER,
  classifyBp,
  computeBpSummary,
  computeWeightSummary,
  filterByDateRange,
} from '../lib/analytics';
import type { BloodPressureEntry, WeightEntry } from '../types/vitals';
import type { LogModalMode } from './LogModal';

interface DashboardViewProps {
  bpEntries: BloodPressureEntry[];
  weightEntries: WeightEntry[];
  goalWeightLbs: number | null;
  isDark: boolean;
  onOpenLog: (mode: LogModalMode) => void;
  onEditBp: (entry: BloodPressureEntry) => void;
  onEditWeight: (entry: WeightEntry) => void;
  onGoToCharts: () => void;
  onGoToHistory: () => void;
  onOpenImport: () => void;
  onLoadDemo: () => Promise<void>;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  bpEntries,
  weightEntries,
  goalWeightLbs,
  isDark,
  onOpenLog,
  onEditBp,
  onEditWeight,
  onGoToCharts,
  onGoToHistory,
  onOpenImport,
  onLoadDemo,
}) => {
  const bp7 = useMemo(() => computeBpSummary(filterByDateRange(bpEntries, '7d')), [bpEntries]);
  const bp30 = useMemo(() => computeBpSummary(filterByDateRange(bpEntries, '30d')), [bpEntries]);
  const weightSummary = useMemo(
    () => computeWeightSummary(weightEntries, goalWeightLbs),
    [weightEntries, goalWeightLbs]
  );

  const latestBp = bpEntries[0] ?? null;
  const latestBpCat = latestBp ? AHA_CATEGORIES[classifyBp(latestBp.systolic, latestBp.diastolic)] : null;

  const recentBp30 = useMemo(
    () =>
      [...filterByDateRange(bpEntries, '30d')].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      ),
    [bpEntries]
  );

  const recentWeight30 = useMemo(
    () =>
      [...filterByDateRange(weightEntries, '30d')].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      ),
    [weightEntries]
  );

  const recentCombined = useMemo(() => {
    const items = [
      ...bpEntries.slice(0, 6).map((e) => ({ kind: 'bp' as const, ts: e.timestamp, bp: e })),
      ...weightEntries.slice(0, 6).map((e) => ({ kind: 'weight' as const, ts: e.timestamp, weight: e })),
    ];
    return items
      .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
      .slice(0, 6);
  }, [bpEntries, weightEntries]);

  const sparkOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { enabled: true },
      },
      scales: {
        x: { display: false, type: 'time' as const },
        y: {
          display: true,
          grid: { color: isDark ? 'rgba(148,163,184,0.1)' : 'rgba(148,163,184,0.18)' },
          ticks: {
            maxTicksLimit: 3,
            font: { size: 10 },
            color: isDark ? '#94a3b8' : '#64748b',
          },
        },
      },
      elements: {
        point: { radius: 2, hoverRadius: 4 },
        line: { tension: 0.3, borderWidth: 2 },
      },
    }),
    [isDark]
  );

  const isEmpty = bpEntries.length === 0 && weightEntries.length === 0;

  if (isEmpty) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Welcome to Vitals</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Your local-first blood pressure & weight tracker with Google Sheets sync.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="max-w-lg">
            <h2 className="text-lg font-semibold">Get started in seconds</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Log your first reading right now, import your existing history from MyFitnessPal or Google Sheets,
              or load 90 days of sample data to explore all charts and reports.
            </p>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <button
              onClick={() => onOpenLog('bp')}
              className="flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700"
            >
              <Plus className="h-4 w-4" />
              Log First Reading
            </button>
            <button
              onClick={onOpenImport}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Upload className="h-4 w-4" />
              Import CSV History
            </button>
            <button
              onClick={() => void onLoadDemo()}
              className="flex items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700 transition hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
            >
              <Sparkles className="h-4 w-4" />
              Load 90-Day Demo
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + quick log triggers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {format(new Date(), 'EEEE, MMMM d, yyyy')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onOpenLog('bp')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300"
          >
            <HeartPulse className="h-3.5 w-3.5" />
            + BP
          </button>
          <button
            onClick={() => onOpenLog('weight')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-100 dark:bg-sky-500/15 dark:text-sky-300"
          >
            <Scale className="h-3.5 w-3.5" />
            + Weight
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Blood Pressure Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <HeartPulse className="h-4 w-4 text-rose-500" />
              Blood Pressure
            </div>
            {latestBpCat && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${latestBpCat.badgeClass}`}>
                {latestBpCat.label}
              </span>
            )}
          </div>

          {latestBp ? (
            <>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight">
                  {latestBp.systolic}/{latestBp.diastolic}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">mmHg</span>
                {latestBp.pulse !== null && (
                  <span className="ml-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {latestBp.pulse} bpm
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Latest: {format(new Date(latestBp.timestamp), 'MMM d, h:mm a')}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">7-Day Avg</div>
                  <div className="mt-0.5 text-sm font-bold">
                    {bp7.avgSys !== null ? `${bp7.avgSys}/${bp7.avgDia}` : '—'}
                    {bp7.count > 0 && (
                      <span className="ml-1 text-[11px] font-normal text-slate-400">({bp7.count})</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">30-Day Avg</div>
                  <div className="mt-0.5 text-sm font-bold">
                    {bp30.avgSys !== null ? `${bp30.avgSys}/${bp30.avgDia}` : '—'}
                    {bp30.count > 0 && (
                      <span className="ml-1 text-[11px] font-normal text-slate-400">({bp30.count})</span>
                    )}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-4 text-sm text-slate-500">No blood pressure readings yet.</div>
          )}
        </div>

        {/* Weight Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Scale className="h-4 w-4 text-sky-500" />
              Weight
            </div>
            {weightSummary.weeklyRateLbs !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  weightSummary.weeklyRateLbs <= 0
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                    : 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                }`}
              >
                {weightSummary.weeklyRateLbs <= 0 ? (
                  <TrendingDown className="h-3 w-3" />
                ) : (
                  <TrendingUp className="h-3 w-3" />
                )}
                {weightSummary.weeklyRateLbs > 0 ? '+' : ''}
                {weightSummary.weeklyRateLbs.toFixed(1)} lbs/wk
              </span>
            )}
          </div>

          {weightSummary.latest ? (
            <>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight">
                  {weightSummary.latest.weightLbs.toFixed(1)}
                </span>
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">lbs</span>
                {weightSummary.latestBodyFatPct !== null && (
                  <span className="ml-2 text-sm font-semibold text-slate-600 dark:text-slate-300">
                    {weightSummary.latestBodyFatPct.toFixed(1)}% BF
                  </span>
                )}
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Latest: {format(new Date(weightSummary.latest.timestamp), 'MMM d, h:mm a')}
                {goalWeightLbs !== null && weightSummary.deltaToGoal !== null && (
                  <span className="ml-2 font-medium text-sky-600 dark:text-sky-400">
                    • {weightSummary.deltaToGoal > 0 ? `${weightSummary.deltaToGoal} lbs to goal` : 'At/below goal!'}
                  </span>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">7-Day Avg</div>
                  <div className="mt-0.5 text-sm font-bold">
                    {weightSummary.avg7d !== null ? `${weightSummary.avg7d.toFixed(1)} lbs` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">30-Day Avg</div>
                  <div className="mt-0.5 text-sm font-bold">
                    {weightSummary.avg30d !== null ? `${weightSummary.avg30d.toFixed(1)} lbs` : '—'}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-4 text-sm text-slate-500">No weight entries yet.</div>
          )}
        </div>
      </div>

      {/* AHA Zone Breakdown Bar (Last 30 Days) */}
      {bp30.count > 0 && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">AHA Blood Pressure Zones (Last 30 Days)</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">{bp30.count} readings</span>
          </div>
          <div className="mt-3 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            {AHA_ORDER.map((cat) => {
              const pct = bp30.zonePercents[cat];
              if (pct <= 0) return null;
              return (
                <div
                  key={cat}
                  style={{ width: `${pct}%`, backgroundColor: AHA_CATEGORIES[cat].color }}
                  title={`${AHA_CATEGORIES[cat].label}: ${bp30.zoneCounts[cat]} (${pct}%)`}
                />
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
            {AHA_ORDER.map((cat) => {
              const count = bp30.zoneCounts[cat];
              if (count === 0) return null;
              const info = AHA_CATEGORIES[cat];
              return (
                <div key={cat} className="flex items-center gap-1.5 text-xs">
                  <span className={`h-2.5 w-2.5 rounded-full ${info.dotClass}`} />
                  <span className="font-medium">{info.shortLabel}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {bp30.zonePercents[cat]}% ({count})
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Mini 30-Day Trend Sparklines */}
      <div className="grid gap-4 md:grid-cols-2">
        <button
          onClick={onGoToCharts}
          className="group rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition hover:border-rose-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-rose-500/40"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              30-Day BP Trend
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 group-hover:translate-x-0.5 transition dark:text-rose-400">
              Full Charts <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="h-32">
            {recentBp30.length >= 2 ? (
              <Line
                options={sparkOptions}
                data={{
                  datasets: [
                    {
                      label: 'Systolic',
                      data: recentBp30.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.systolic })),
                      borderColor: '#e11d48',
                      backgroundColor: '#e11d48',
                    },
                    {
                      label: 'Diastolic',
                      data: recentBp30.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.diastolic })),
                      borderColor: '#fb7185',
                      backgroundColor: '#fb7185',
                    },
                  ],
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Log at least 2 readings in 30 days to see trend
              </div>
            )}
          </div>
        </button>

        <button
          onClick={onGoToCharts}
          className="group rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-500/40"
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              30-Day Weight Trend
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 group-hover:translate-x-0.5 transition dark:text-sky-400">
              Full Charts <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="h-32">
            {recentWeight30.length >= 2 ? (
              <Line
                options={sparkOptions}
                data={{
                  datasets: [
                    {
                      label: 'Weight (lbs)',
                      data: recentWeight30.map((e) => ({
                        x: new Date(e.timestamp).getTime(),
                        y: e.weightLbs,
                      })),
                      borderColor: '#0284c7',
                      backgroundColor: 'rgba(2, 132, 199, 0.12)',
                      fill: true,
                    },
                  ],
                }}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Log at least 2 weights in 30 days to see trend
              </div>
            )}
          </div>
        </button>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent Entries</h2>
          <button
            onClick={onGoToHistory}
            className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
          >
            View all history
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {recentCombined.map((item) => {
            if (item.kind === 'bp') {
              const e = item.bp;
              const cat = AHA_CATEGORIES[classifyBp(e.systolic, e.diastolic)];
              return (
                <button
                  key={`bp-${e.id}`}
                  onClick={() => onEditBp(e)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-lg px-1"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400">
                      <HeartPulse className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold">
                          {e.systolic}/{e.diastolic}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}>
                          {cat.shortLabel}
                        </span>
                        {e.pulse !== null && (
                          <span className="text-xs text-slate-500 dark:text-slate-400">{e.pulse} bpm</span>
                        )}
                      </div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {format(new Date(e.timestamp), 'MMM d, h:mm a')}
                        {e.tags.length > 0 && ` • ${e.tags.join(', ')}`}
                        {e.notes && ` — ${e.notes}`}
                      </div>
                    </div>
                  </div>
                </button>
              );
            }

            const w = item.weight;
            return (
              <button
                key={`w-${w.id}`}
                onClick={() => onEditWeight(w)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-lg px-1"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
                    <Scale className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{w.weightLbs.toFixed(1)} lbs</span>
                      {w.bodyFatPct !== null && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-500/20 dark:text-sky-300">
                          {w.bodyFatPct.toFixed(1)}% BF
                        </span>
                      )}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {format(new Date(w.timestamp), 'MMM d, h:mm a')}
                      {w.notes && ` — ${w.notes}`}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
