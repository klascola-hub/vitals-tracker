import React, { useMemo, useState } from 'react';
import { Line } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import { format } from 'date-fns';
import { Printer } from 'lucide-react';
import '../lib/chartSetup';
import {
  AHA_CATEGORIES,
  AHA_ORDER,
  classifyBp,
  computeBpSummary,
  computeRollingAverage,
  computeTimeOfDayBreakdown,
  computeWeightSummary,
  filterByDateRange,
} from '../lib/analytics';
import type { BloodPressureEntry, DateRangeKey, WeightEntry } from '../types/vitals';

interface ReportViewProps {
  bpEntries: BloodPressureEntry[];
  weightEntries: WeightEntry[];
  goalWeightLbs: number | null;
  patientName: string;
}

const REPORT_RANGES: { key: DateRangeKey; label: string }[] = [
  { key: '30d', label: 'Last 30 Days' },
  { key: '90d', label: 'Last 90 Days' },
  { key: '1y', label: 'Last 12 Months' },
  { key: 'all', label: 'All Time' },
];

export const ReportView: React.FC<ReportViewProps> = ({
  bpEntries,
  weightEntries,
  goalWeightLbs,
  patientName,
}) => {
  const [range, setRange] = useState<DateRangeKey>('90d');

  const filteredBp = useMemo(
    () =>
      [...filterByDateRange(bpEntries, range)].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [bpEntries, range]
  );

  const filteredWeight = useMemo(
    () =>
      [...filterByDateRange(weightEntries, range)].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [weightEntries, range]
  );

  const bpAsc = useMemo(() => [...filteredBp].reverse(), [filteredBp]);
  const weightAsc = useMemo(() => [...filteredWeight].reverse(), [filteredWeight]);

  const bpSummary = useMemo(() => computeBpSummary(filteredBp), [filteredBp]);
  const tod = useMemo(() => computeTimeOfDayBreakdown(filteredBp), [filteredBp]);
  const weightSummary = useMemo(
    () => computeWeightSummary(filteredWeight, goalWeightLbs),
    [filteredWeight, goalWeightLbs]
  );

  const startWeight = weightAsc[0]?.weightLbs ?? null;
  const endWeight = weightAsc[weightAsc.length - 1]?.weightLbs ?? null;
  const netWeightChange =
    startWeight !== null && endWeight !== null
      ? Math.round((endWeight - startWeight) * 10) / 10
      : null;

  // Always light-themed charts for clean white-paper printing
  const printChartOptions: ChartOptions<'line'> = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: '#334155', usePointStyle: true, boxWidth: 8, font: { size: 10 } },
        },
      },
      scales: {
        x: {
          type: 'time',
          grid: { color: '#e2e8f0' },
          ticks: { color: '#475569', font: { size: 10 }, maxRotation: 0 },
        },
        y: {
          grid: { color: '#e2e8f0' },
          ticks: { color: '#475569', font: { size: 10 } },
        },
      },
    }),
    []
  );

  const bpChartData = useMemo(() => {
    const sys = bpAsc.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.systolic }));
    const dia = bpAsc.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.diastolic }));
    return {
      datasets: [
        {
          label: 'Systolic',
          data: sys,
          borderColor: 'rgba(225, 29, 72, 0.45)',
          backgroundColor: '#e11d48',
          pointRadius: 2,
          borderWidth: 1,
        },
        {
          label: 'Systolic 7d Avg',
          data: computeRollingAverage(sys, 7),
          borderColor: '#e11d48',
          backgroundColor: '#e11d48',
          pointRadius: 0,
          borderWidth: 2.2,
          tension: 0.3,
        },
        {
          label: 'Diastolic',
          data: dia,
          borderColor: 'rgba(249, 115, 22, 0.45)',
          backgroundColor: '#f97316',
          pointRadius: 2,
          borderWidth: 1,
        },
        {
          label: 'Diastolic 7d Avg',
          data: computeRollingAverage(dia, 7),
          borderColor: '#ea580c',
          backgroundColor: '#ea580c',
          pointRadius: 0,
          borderWidth: 2.2,
          tension: 0.3,
        },
      ],
    };
  }, [bpAsc]);

  const weightChartData = useMemo(() => {
    const pts = weightAsc.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.weightLbs }));
    return {
      datasets: [
        {
          label: 'Weight (lbs)',
          data: pts,
          borderColor: 'rgba(2, 132, 199, 0.45)',
          backgroundColor: '#0284c7',
          pointRadius: 2,
          borderWidth: 1,
        },
        {
          label: '7d Avg (lbs)',
          data: computeRollingAverage(pts, 7),
          borderColor: '#0284c7',
          backgroundColor: '#0284c7',
          pointRadius: 0,
          borderWidth: 2.4,
          tension: 0.3,
        },
      ],
    };
  }, [weightAsc]);

  const rangeLabel = REPORT_RANGES.find((r) => r.key === range)?.label ?? 'Report';

  return (
    <div className="space-y-5">
      {/* Screen-only toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Doctor-Ready Report</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clean printable clinical summary — use Print → Save as PDF to bring to appointments
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as DateRangeKey)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900"
          >
            {REPORT_RANGES.map((r) => (
              <option key={r.key} value={r.key}>
                {r.label}
              </option>
            ))}
          </select>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Printable White Sheet */}
      <article className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xs print:border-0 print:p-0 print:shadow-none sm:p-8">
        {/* Clinical Header */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Home Blood Pressure & Weight Summary
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              {patientName ? `Patient: ${patientName} • ` : ''}
              Period: <strong>{rangeLabel}</strong> • Generated {format(new Date(), 'MMMM d, yyyy')}
            </p>
          </div>
          <div className="text-right text-xs text-slate-600">
            <div>
              BP Readings: <strong>{filteredBp.length}</strong>
            </div>
            <div>
              Weight Entries: <strong>{filteredWeight.length}</strong>
            </div>
          </div>
        </header>

        {/* Summary KPIs */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 print-break-avoid">
          {/* BP Clinical Summary */}
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Blood Pressure Summary
            </div>
            {bpSummary.count > 0 && bpSummary.avgCategory ? (
              <>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold">
                    {bpSummary.avgSys}/{bpSummary.avgDia}
                  </span>
                  <span className="text-xs text-slate-500">mmHg avg</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${AHA_CATEGORIES[bpSummary.avgCategory].badgeClass}`}
                  >
                    {AHA_CATEGORIES[bpSummary.avgCategory].label}
                  </span>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs">
                  <dt className="text-slate-500">Systolic Range:</dt>
                  <dd className="font-semibold">
                    {bpSummary.minSys}–{bpSummary.maxSys} mmHg
                  </dd>
                  <dt className="text-slate-500">Diastolic Range:</dt>
                  <dd className="font-semibold">
                    {bpSummary.minDia}–{bpSummary.maxDia} mmHg
                  </dd>
                  <dt className="text-slate-500">Average Pulse:</dt>
                  <dd className="font-semibold">
                    {bpSummary.avgPulse !== null ? `${bpSummary.avgPulse} bpm` : '—'}
                  </dd>
                  <dt className="text-slate-500">Morning Avg:</dt>
                  <dd className="font-semibold">
                    {tod.morning.avgSys !== null
                      ? `${tod.morning.avgSys}/${tod.morning.avgDia} (${tod.morning.count})`
                      : '—'}
                  </dd>
                  <dt className="text-slate-500">Evening Avg:</dt>
                  <dd className="font-semibold">
                    {tod.evening.avgSys !== null
                      ? `${tod.evening.avgSys}/${tod.evening.avgDia} (${tod.evening.count})`
                      : '—'}
                  </dd>
                </dl>
              </>
            ) : (
              <p className="mt-2 text-xs text-slate-500">No blood pressure readings in this period.</p>
            )}
          </div>

          {/* Weight Clinical Summary */}
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Weight Summary
            </div>
            {weightSummary.latest ? (
              <>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-2xl font-extrabold">
                    {weightSummary.latest.weightLbs.toFixed(1)}
                  </span>
                  <span className="text-xs text-slate-500">lbs latest</span>
                  {netWeightChange !== null && (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                      {netWeightChange > 0 ? `+${netWeightChange}` : netWeightChange} lbs in period
                    </span>
                  )}
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-y-1.5 text-xs">
                  <dt className="text-slate-500">Period Range:</dt>
                  <dd className="font-semibold">
                    {weightSummary.min?.toFixed(1)}–{weightSummary.max?.toFixed(1)} lbs
                  </dd>
                  <dt className="text-slate-500">Weekly Trend:</dt>
                  <dd className="font-semibold">
                    {weightSummary.weeklyRateLbs !== null
                      ? `${weightSummary.weeklyRateLbs > 0 ? '+' : ''}${weightSummary.weeklyRateLbs.toFixed(2)} lbs/wk`
                      : '—'}
                  </dd>
                  <dt className="text-slate-500">Goal Weight:</dt>
                  <dd className="font-semibold">
                    {goalWeightLbs !== null ? `${goalWeightLbs} lbs` : 'Not set'}
                  </dd>
                  <dt className="text-slate-500">Latest Body Fat:</dt>
                  <dd className="font-semibold">
                    {weightSummary.latestBodyFatPct !== null
                      ? `${weightSummary.latestBodyFatPct.toFixed(1)}%`
                      : '—'}
                  </dd>
                </dl>
              </>
            ) : (
              <p className="mt-2 text-xs text-slate-500">No weight entries in this period.</p>
            )}
          </div>
        </div>

        {/* AHA Zone Distribution */}
        {bpSummary.count > 0 && (
          <div className="mt-4 rounded-xl border border-slate-200 p-4 print-break-avoid">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
              AHA/ACC Category Distribution ({bpSummary.count} readings)
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {AHA_ORDER.map((cat) => {
                const info = AHA_CATEGORIES[cat];
                return (
                  <div key={cat} className="rounded-lg bg-slate-50 px-3 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: info.color }}
                      />
                      {info.shortLabel}
                    </div>
                    <div className="mt-0.5 text-sm font-bold">
                      {bpSummary.zonePercents[cat]}%
                      <span className="ml-1 text-[11px] font-normal text-slate-500">
                        ({bpSummary.zoneCounts[cat]})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Embedded Charts */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 print-break-avoid">
          {bpAsc.length >= 2 && (
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="mb-1 text-xs font-bold text-slate-700">Blood Pressure Trend</div>
              <div className="h-48">
                <Line data={bpChartData} options={printChartOptions} />
              </div>
            </div>
          )}
          {weightAsc.length >= 2 && (
            <div className="rounded-xl border border-slate-200 p-3">
              <div className="mb-1 text-xs font-bold text-slate-700">Weight Trend</div>
              <div className="h-48">
                <Line data={weightChartData} options={printChartOptions} />
              </div>
            </div>
          )}
        </div>

        {/* Detailed BP Reading Log */}
        {filteredBp.length > 0 && (
          <div className="mt-6">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              Blood Pressure Reading Log {filteredBp.length > 60 ? '(Most Recent 60)' : ''}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b-2 border-slate-200 text-slate-600">
                    <th className="py-1.5 pr-3">Date & Time</th>
                    <th className="py-1.5 pr-3">BP (mmHg)</th>
                    <th className="py-1.5 pr-3">Pulse</th>
                    <th className="py-1.5 pr-3">AHA Zone</th>
                    <th className="py-1.5 pr-3">Tags</th>
                    <th className="py-1.5">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBp.slice(0, 60).map((e) => {
                    const cat = AHA_CATEGORIES[classifyBp(e.systolic, e.diastolic)];
                    return (
                      <tr key={e.id}>
                        <td className="py-1.5 pr-3 whitespace-nowrap">
                          {format(new Date(e.timestamp), 'MMM d, yyyy h:mm a')}
                        </td>
                        <td className="py-1.5 pr-3 font-bold">
                          {e.systolic}/{e.diastolic}
                        </td>
                        <td className="py-1.5 pr-3">{e.pulse ?? '—'}</td>
                        <td className="py-1.5 pr-3">{cat.shortLabel}</td>
                        <td className="py-1.5 pr-3">{e.tags.join(', ') || '—'}</td>
                        <td className="py-1.5 text-slate-600">{e.notes || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <footer className="mt-6 border-t border-slate-200 pt-3 text-[10px] text-slate-400">
          Generated by Vitals (self-tracked home measurements). AHA/ACC blood pressure categories are provided for
          informational reference and should be reviewed with a qualified healthcare clinician.
        </footer>
      </article>
    </div>
  );
};
