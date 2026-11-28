import React, { useMemo, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import type { ChartOptions } from 'chart.js';
import {
  Activity,
  GitCompareArrows,
  HeartPulse,
  Moon,
  Scale,
  Sun,
  Sunset,
  Tag,
} from 'lucide-react';
import '../lib/chartSetup';
import {
  AHA_CATEGORIES,
  computeBpSummary,
  computeRollingAverage,
  computeTagBreakdown,
  computeTimeOfDayBreakdown,
  computeWeightBpCorrelation,
  filterByDateRange,
} from '../lib/analytics';
import type { BloodPressureEntry, DateRangeKey, WeightEntry } from '../types/vitals';

interface ChartsViewProps {
  bpEntries: BloodPressureEntry[];
  weightEntries: WeightEntry[];
  goalWeightLbs: number | null;
  availableTags: string[];
  isDark: boolean;
}

const RANGES: { key: DateRangeKey; label: string }[] = [
  { key: '7d', label: '7D' },
  { key: '30d', label: '30D' },
  { key: '90d', label: '90D' },
  { key: '1y', label: '1Y' },
  { key: 'all', label: 'All' },
];

export const ChartsView: React.FC<ChartsViewProps> = ({
  bpEntries,
  weightEntries,
  goalWeightLbs,
  availableTags,
  isDark,
}) => {
  const [range, setRange] = useState<DateRangeKey>('90d');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [showZones, setShowZones] = useState(true);
  const [showMovingAvg, setShowMovingAvg] = useState(true);
  const [showPulse, setShowPulse] = useState(false);
  const [showBodyFat, setShowBodyFat] = useState(true);

  const rangeBp = useMemo(() => {
    const inRange = filterByDateRange(bpEntries, range);
    const filtered = selectedTag ? inRange.filter((e) => e.tags.includes(selectedTag)) : inRange;
    return [...filtered].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }, [bpEntries, range, selectedTag]);

  // Unfiltered by tag for tag breakdown table
  const rangeBpAllTags = useMemo(
    () =>
      [...filterByDateRange(bpEntries, range)].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      ),
    [bpEntries, range]
  );

  const rangeWeight = useMemo(
    () =>
      [...filterByDateRange(weightEntries, range)].sort(
        (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      ),
    [weightEntries, range]
  );

  const bpSummary = useMemo(() => computeBpSummary(rangeBp), [rangeBp]);
  const todBreakdown = useMemo(() => computeTimeOfDayBreakdown(rangeBp), [rangeBp]);
  const tagBreakdown = useMemo(() => computeTagBreakdown(rangeBpAllTags), [rangeBpAllTags]);
  const correlation = useMemo(
    () => computeWeightBpCorrelation(rangeBpAllTags, rangeWeight),
    [rangeBpAllTags, rangeWeight]
  );

  const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(148, 163, 184, 0.22)';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const legendColor = isDark ? '#cbd5e1' : '#334155';

  // --- Blood Pressure Chart ---
  const bpChartData = useMemo(() => {
    const sysPts = rangeBp.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.systolic }));
    const diaPts = rangeBp.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.diastolic }));
    const pulsePts = rangeBp
      .filter((e) => e.pulse !== null)
      .map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.pulse as number }));

    const datasets = [
      {
        label: 'Systolic',
        data: sysPts,
        borderColor: showMovingAvg ? 'rgba(225, 29, 72, 0.4)' : '#e11d48',
        backgroundColor: '#e11d48',
        pointRadius: rangeBp.length > 60 ? 2.5 : 3.5,
        borderWidth: showMovingAvg ? 1.2 : 2,
        tension: 0.2,
      },
      {
        label: 'Diastolic',
        data: diaPts,
        borderColor: showMovingAvg ? 'rgba(249, 115, 22, 0.4)' : '#f97316',
        backgroundColor: '#f97316',
        pointRadius: rangeBp.length > 60 ? 2.5 : 3.5,
        borderWidth: showMovingAvg ? 1.2 : 2,
        tension: 0.2,
      },
    ];

    if (showMovingAvg && rangeBp.length >= 3) {
      datasets.push(
        {
          label: 'Systolic (7d avg)',
          data: computeRollingAverage(sysPts, 7),
          borderColor: '#e11d48',
          backgroundColor: '#e11d48',
          pointRadius: 0,
          borderWidth: 2.8,
          tension: 0.35,
        },
        {
          label: 'Diastolic (7d avg)',
          data: computeRollingAverage(diaPts, 7),
          borderColor: '#ea580c',
          backgroundColor: '#ea580c',
          pointRadius: 0,
          borderWidth: 2.8,
          tension: 0.35,
        }
      );
    }

    if (showPulse && pulsePts.length > 0) {
      datasets.push({
        label: 'Pulse (bpm)',
        data: pulsePts,
        borderColor: '#8b5cf6',
        backgroundColor: '#8b5cf6',
        pointRadius: 2.5,
        borderWidth: 1.8,
        tension: 0.25,
      });
    }

    return { datasets };
  }, [rangeBp, showMovingAvg, showPulse]);

  const bpChartOptions = useMemo<ChartOptions<'line'>>(() => {
    const annotations: Record<string, object> = showZones
      ? {
          normalZone: {
            type: 'box',
            yMin: 50,
            yMax: 120,
            backgroundColor: isDark ? 'rgba(16, 185, 129, 0.08)' : 'rgba(16, 185, 129, 0.07)',
            borderWidth: 0,
          },
          elevatedZone: {
            type: 'box',
            yMin: 120,
            yMax: 130,
            backgroundColor: isDark ? 'rgba(245, 158, 11, 0.09)' : 'rgba(245, 158, 11, 0.08)',
            borderWidth: 0,
          },
          stage1Zone: {
            type: 'box',
            yMin: 130,
            yMax: 140,
            backgroundColor: isDark ? 'rgba(249, 115, 22, 0.1)' : 'rgba(249, 115, 22, 0.09)',
            borderWidth: 0,
          },
          stage2Zone: {
            type: 'box',
            yMin: 140,
            yMax: 210,
            backgroundColor: isDark ? 'rgba(239, 68, 68, 0.1)' : 'rgba(239, 68, 68, 0.08)',
            borderWidth: 0,
          },
          line120: {
            type: 'line',
            yMin: 120,
            yMax: 120,
            borderColor: 'rgba(16, 185, 129, 0.5)',
            borderWidth: 1,
            borderDash: [4, 4],
          },
          line140: {
            type: 'line',
            yMin: 140,
            yMax: 140,
            borderColor: 'rgba(239, 68, 68, 0.5)',
            borderWidth: 1,
            borderDash: [4, 4],
          },
          line80: {
            type: 'line',
            yMin: 80,
            yMax: 80,
            borderColor: 'rgba(148, 163, 184, 0.45)',
            borderWidth: 1,
            borderDash: [3, 3],
          },
        }
      : {};

    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: { color: legendColor, usePointStyle: true, boxWidth: 8, font: { size: 11 } },
        },
        annotation: { annotations },
      },
      scales: {
        x: {
          type: 'time',
          grid: { color: gridColor },
          ticks: { color: tickColor, maxRotation: 0, autoSkipPadding: 18, font: { size: 11 } },
        },
        y: {
          suggestedMin: 60,
          suggestedMax: 155,
          grid: { color: gridColor },
          ticks: { color: tickColor, font: { size: 11 } },
          title: { display: true, text: 'mmHg', color: tickColor, font: { size: 11 } },
        },
      },
    };
  }, [showZones, isDark, gridColor, tickColor, legendColor]);

  // --- Weight Chart ---
  const hasBodyFat = useMemo(
    () => rangeWeight.some((w) => w.bodyFatPct !== null),
    [rangeWeight]
  );

  const weightChartData = useMemo(() => {
    const wPts = rangeWeight.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.weightLbs }));
    const bfPts = rangeWeight
      .filter((e) => e.bodyFatPct !== null)
      .map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.bodyFatPct as number }));

    const datasets: {
      label: string;
      data: { x: number; y: number }[];
      borderColor: string;
      backgroundColor: string;
      yAxisID: string;
      pointRadius: number;
      borderWidth: number;
      tension: number;
      fill?: boolean;
    }[] = [
      {
        label: 'Weight (lbs)',
        data: wPts,
        borderColor: showMovingAvg ? 'rgba(2, 132, 199, 0.35)' : '#0284c7',
        backgroundColor: '#0284c7',
        yAxisID: 'y',
        pointRadius: rangeWeight.length > 60 ? 2.5 : 3.5,
        borderWidth: showMovingAvg ? 1.2 : 2,
        tension: 0.2,
      },
    ];

    if (showMovingAvg && wPts.length >= 3) {
      datasets.push({
        label: '7-Day Trend',
        data: computeRollingAverage(wPts, 7),
        borderColor: '#0284c7',
        backgroundColor: 'rgba(2, 132, 199, 0.1)',
        yAxisID: 'y',
        pointRadius: 0,
        borderWidth: 2.8,
        tension: 0.35,
        fill: true,
      });
    }

    if (showBodyFat && bfPts.length > 0) {
      datasets.push({
        label: 'Body Fat %',
        data: bfPts,
        borderColor: '#10b981',
        backgroundColor: '#10b981',
        yAxisID: 'y1',
        pointRadius: 3,
        borderWidth: 2,
        tension: 0.25,
      });
    }

    return { datasets };
  }, [rangeWeight, showMovingAvg, showBodyFat]);

  const weightChartOptions = useMemo<ChartOptions<'line'>>(() => {
    const annotations: Record<string, object> =
      goalWeightLbs !== null
        ? {
            goalLine: {
              type: 'line',
              yMin: goalWeightLbs,
              yMax: goalWeightLbs,
              borderColor: '#10b981',
              borderWidth: 2,
              borderDash: [6, 4],
              label: {
                display: true,
                content: `Goal: ${goalWeightLbs} lbs`,
                position: 'end',
                backgroundColor: '#10b981',
                color: '#ffffff',
                font: { size: 10, weight: 'bold' },
              },
            },
          }
        : {};

    return {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: { color: legendColor, usePointStyle: true, boxWidth: 8, font: { size: 11 } },
        },
        annotation: { annotations },
      },
      scales: {
        x: {
          type: 'time',
          grid: { color: gridColor },
          ticks: { color: tickColor, maxRotation: 0, autoSkipPadding: 18, font: { size: 11 } },
        },
        y: {
          position: 'left',
          grid: { color: gridColor },
          ticks: { color: tickColor, font: { size: 11 } },
          title: { display: true, text: 'lbs', color: tickColor, font: { size: 11 } },
        },
        ...(showBodyFat && hasBodyFat
          ? {
              y1: {
                position: 'right' as const,
                grid: { drawOnChartArea: false },
                ticks: { color: '#10b981', font: { size: 11 } },
                title: { display: true, text: 'Body Fat %', color: '#10b981', font: { size: 11 } },
              },
            }
          : {}),
      },
    };
  }, [goalWeightLbs, showBodyFat, hasBodyFat, gridColor, tickColor, legendColor]);

  // --- AM / Midday / PM Comparison Bar Chart ---
  const todBarData = useMemo(
    () => ({
      labels: ['Morning', 'Midday', 'Evening'],
      datasets: [
        {
          label: 'Avg Systolic',
          data: [
            todBreakdown.morning.avgSys ?? 0,
            todBreakdown.midday.avgSys ?? 0,
            todBreakdown.evening.avgSys ?? 0,
          ],
          backgroundColor: '#e11d48',
          borderRadius: 6,
        },
        {
          label: 'Avg Diastolic',
          data: [
            todBreakdown.morning.avgDia ?? 0,
            todBreakdown.midday.avgDia ?? 0,
            todBreakdown.evening.avgDia ?? 0,
          ],
          backgroundColor: '#fb923c',
          borderRadius: 6,
        },
      ],
    }),
    [todBreakdown]
  );

  const todBarOptions = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: legendColor, usePointStyle: true, boxWidth: 8, font: { size: 11 } },
        },
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: tickColor, font: { size: 11 } } },
        y: {
          suggestedMin: 50,
          suggestedMax: 150,
          grid: { color: gridColor },
          ticks: { color: tickColor, font: { size: 11 } },
        },
      },
    }),
    [gridColor, tickColor, legendColor]
  );

  // --- Weight vs BP Correlation Dual-Axis Chart ---
  const correlationChartData = useMemo(() => {
    const wPts = computeRollingAverage(
      rangeWeight.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.weightLbs })),
      14
    );
    const sysPts = computeRollingAverage(
      rangeBpAllTags.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.systolic })),
      14
    );
    const diaPts = computeRollingAverage(
      rangeBpAllTags.map((e) => ({ x: new Date(e.timestamp).getTime(), y: e.diastolic })),
      14
    );

    return {
      datasets: [
        {
          label: 'Weight (14d trend, lbs)',
          data: wPts,
          borderColor: '#0284c7',
          backgroundColor: '#0284c7',
          yAxisID: 'yWeight',
          pointRadius: 0,
          borderWidth: 2.5,
          tension: 0.35,
        },
        {
          label: 'Systolic (14d trend, mmHg)',
          data: sysPts,
          borderColor: '#e11d48',
          backgroundColor: '#e11d48',
          yAxisID: 'yBp',
          pointRadius: 0,
          borderWidth: 2.5,
          tension: 0.35,
        },
        {
          label: 'Diastolic (14d trend, mmHg)',
          data: diaPts,
          borderColor: '#f97316',
          backgroundColor: '#f97316',
          yAxisID: 'yBp',
          pointRadius: 0,
          borderWidth: 2,
          borderDash: [4, 3],
          tension: 0.35,
        },
      ],
    };
  }, [rangeWeight, rangeBpAllTags]);

  const correlationChartOptions = useMemo<ChartOptions<'line'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'nearest', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: { color: legendColor, usePointStyle: true, boxWidth: 8, font: { size: 11 } },
        },
      },
      scales: {
        x: {
          type: 'time',
          grid: { color: gridColor },
          ticks: { color: tickColor, maxRotation: 0, autoSkipPadding: 18, font: { size: 11 } },
        },
        yWeight: {
          position: 'left',
          grid: { color: gridColor },
          ticks: { color: '#0284c7', font: { size: 11 } },
          title: { display: true, text: 'Weight (lbs)', color: '#0284c7', font: { size: 11 } },
        },
        yBp: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#e11d48', font: { size: 11 } },
          title: { display: true, text: 'BP (mmHg)', color: '#e11d48', font: { size: 11 } },
        },
      },
    }),
    [gridColor, tickColor, legendColor]
  );

  const describeCorrelation = (r: number | null) => {
    if (r === null) return 'Need at least 3 overlapping weeks of BP and weight data.';
    const abs = Math.abs(r);
    const dir = r > 0 ? 'positive' : 'negative';
    if (abs >= 0.7) return `Strong ${dir} weekly correlation (r = ${r.toFixed(2)})`;
    if (abs >= 0.4) return `Moderate ${dir} weekly correlation (r = ${r.toFixed(2)})`;
    if (abs >= 0.2) return `Mild ${dir} weekly correlation (r = ${r.toFixed(2)})`;
    return `Minimal linear correlation over this range (r = ${r.toFixed(2)})`;
  };

  return (
    <div className="space-y-6">
      {/* Header & Range Zoom Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Charts & Analytics</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            AHA clinical zones, rolling averages, AM/PM split, tags & weight correlation
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 dark:bg-slate-800">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                range === r.key
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Interactive Tag Filter Bar for BP Charts */}
      {availableTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
            <Tag className="h-3.5 w-3.5" />
            Filter BP:
          </span>
          <button
            onClick={() => setSelectedTag('')}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              !selectedTag
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
            }`}
          >
            All Readings
          </button>
          {availableTags.map((tag) => (
            <button
              key={tag}
              onClick={() => setSelectedTag(selectedTag === tag ? '' : tag)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                selectedTag === tag
                  ? 'bg-rose-600 text-white'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      )}

      {/* 1. Blood Pressure Trend Chart */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <HeartPulse className="h-4 w-4 text-rose-500" />
              Blood Pressure Trend
              {selectedTag && (
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                  {selectedTag}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {bpSummary.count > 0
                ? `${bpSummary.count} readings • Avg ${bpSummary.avgSys}/${bpSummary.avgDia} mmHg${
                    bpSummary.avgPulse !== null ? ` • Avg Pulse ${bpSummary.avgPulse} bpm` : ''
                  }`
                : 'No readings in this range'}
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => setShowZones((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showZones
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              AHA Zones
            </button>
            <button
              onClick={() => setShowMovingAvg((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showMovingAvg
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              7-Day Avg
            </button>
            <button
              onClick={() => setShowPulse((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showPulse
                  ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              Pulse
            </button>
          </div>
        </div>

        <div className="h-72 sm:h-80">
          {rangeBp.length > 0 ? (
            <Line data={bpChartData} options={bpChartOptions} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No blood pressure readings match this range/filter.
            </div>
          )}
        </div>

        {showZones && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>AHA Systolic Bands:</span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500/40" /> Normal (&lt;120)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-amber-500/40" /> Elevated (120–129)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-orange-500/40" /> Stage 1 (130–139)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs bg-rose-500/40" /> Stage 2 (≥140)
            </span>
          </div>
        )}
      </section>

      {/* 2. Weight & Body Fat Trend Chart */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Scale className="h-4 w-4 text-sky-500" />
              Weight Trend
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {rangeWeight.length > 0
                ? `${rangeWeight.length} entries${goalWeightLbs !== null ? ` • Goal ${goalWeightLbs} lbs` : ''}`
                : 'No weight entries in this range'}
            </p>
          </div>
          {hasBodyFat && (
            <button
              onClick={() => setShowBodyFat((v) => !v)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                showBodyFat
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              Body Fat %
            </button>
          )}
        </div>

        <div className="h-72 sm:h-80">
          {rangeWeight.length > 0 ? (
            <Line data={weightChartData} options={weightChartOptions} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              No weight entries in this date range.
            </div>
          )}
        </div>
      </section>

      {/* 3. Morning vs. Evening & Tag Comparisons */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* AM vs PM Card */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Activity className="h-4 w-4 text-amber-500" />
            Morning vs. Evening BP
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Uses explicit Morning/Evening tags first, then local reading time
          </p>

          <div className="mb-4 grid grid-cols-3 gap-2">
            {[
              { label: 'Morning', icon: Sun, data: todBreakdown.morning, color: 'text-amber-500' },
              { label: 'Midday', icon: Sunset, data: todBreakdown.midday, color: 'text-orange-500' },
              { label: 'Evening', icon: Moon, data: todBreakdown.evening, color: 'text-indigo-500' },
            ].map(({ label, icon: Icon, data, color }) => (
              <div
                key={label}
                className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60"
              >
                <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <Icon className={`h-3.5 w-3.5 ${color}`} />
                  {label}
                </div>
                <div className="mt-1 text-base font-bold">
                  {data.avgSys !== null ? `${data.avgSys}/${data.avgDia}` : '—'}
                </div>
                <div className="text-[11px] text-slate-400">{data.count} readings</div>
              </div>
            ))}
          </div>

          <div className="h-48">
            <Bar data={todBarData} options={todBarOptions} />
          </div>
        </section>

        {/* Context Tag Breakdown Card */}
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <Tag className="h-4 w-4 text-rose-500" />
            Context Tag Impact
          </h2>
          <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
            Average BP by tag compared to readings without that tag
          </p>

          {tagBreakdown.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400">
              Add context tags when logging BP to compare patterns here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <th className="pb-2 font-semibold">Tag</th>
                    <th className="pb-2 font-semibold">Count</th>
                    <th className="pb-2 font-semibold">Avg BP</th>
                    <th className="pb-2 font-semibold text-right">vs. Without</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {tagBreakdown.map((row) => {
                    const cat = AHA_CATEGORIES[
                      row.avgSys >= 140 || row.avgDia >= 90
                        ? 'stage2'
                        : row.avgSys >= 130 || row.avgDia >= 80
                        ? 'stage1'
                        : row.avgSys >= 120
                        ? 'elevated'
                        : 'normal'
                    ];
                    return (
                      <tr key={row.tag}>
                        <td className="py-2.5 font-semibold">
                          <button
                            onClick={() => setSelectedTag(selectedTag === row.tag ? '' : row.tag)}
                            className="hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            {row.tag}
                          </button>
                        </td>
                        <td className="py-2.5 text-slate-500 dark:text-slate-400">{row.count}</td>
                        <td className="py-2.5">
                          <span className="font-bold">
                            {row.avgSys}/{row.avgDia}
                          </span>
                          <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}>
                            {cat.shortLabel}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-medium">
                          {row.deltaSysVsWithout !== null && row.deltaDiaVsWithout !== null ? (
                            <span
                              className={
                                row.deltaSysVsWithout > 2
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : row.deltaSysVsWithout < -2
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {row.deltaSysVsWithout > 0 ? `+${row.deltaSysVsWithout}` : row.deltaSysVsWithout} /{' '}
                              {row.deltaDiaVsWithout > 0 ? `+${row.deltaDiaVsWithout}` : row.deltaDiaVsWithout}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* 4. Weight vs. Blood Pressure Correlation Overlay */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <GitCompareArrows className="h-4 w-4 text-sky-500" />
              Weight vs. Blood Pressure Correlation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              14-day smoothed trends overlaid on a shared timeline ({correlation.overlappingWeeks} overlapping weeks)
            </p>
          </div>
          {correlation.pearsonSys !== null && (
            <div className="rounded-xl bg-slate-50 px-3 py-1.5 text-xs dark:bg-slate-800">
              <span className="font-semibold">Systolic vs. Weight: </span>
              <span className="text-slate-600 dark:text-slate-300">
                {describeCorrelation(correlation.pearsonSys)}
              </span>
            </div>
          )}
        </div>

        <div className="h-72 sm:h-80">
          {rangeWeight.length >= 2 && rangeBpAllTags.length >= 2 ? (
            <Line data={correlationChartData} options={correlationChartOptions} />
          ) : (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              Log both blood pressure and weight over multiple days to view correlation trends.
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
