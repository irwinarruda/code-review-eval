'use client';

import { ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';

export const Metrics = [
  { value: ScoreMetric.F1, label: 'F1' },
  { value: ScoreMetric.Precision, label: 'Precision' },
  { value: ScoreMetric.Recall, label: 'Recall' },
];
export const ScaleTicks = [0, 0.25, 0.5, 0.75, 1];
export const AxisTick = { fill: 'var(--muted-foreground)', fontSize: 12 };

export function metricLabel(metric: ScoreMetric) {
  return Metrics.find((item) => item.value === metric)?.label ?? metric;
}

export function SeriesKey({ color, dash }: { color: string; dash?: string }) {
  return (
    <svg aria-hidden="true" className="shrink-0" height="8" viewBox="0 0 24 8" width="24">
      <line stroke={color} strokeDasharray={dash} strokeLinecap="round" strokeWidth="2" x1="1" x2="23" y1="4" y2="4" />
    </svg>
  );
}

export function MetricToggle({ metric, onChange }: { metric: ScoreMetric; onChange: (metric: ScoreMetric) => void }) {
  return (
    <fieldset aria-label="Metric" className="m-0 flex rounded-lg border border-border bg-input/30 p-0.5">
      {Metrics.map((item) => (
        <button
          key={item.value}
          type="button"
          aria-pressed={metric === item.value}
          onClick={() => onChange(item.value)}
          className="h-10 cursor-pointer rounded-md px-3 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-brand-soft aria-pressed:font-medium aria-pressed:text-brand-text pointer-fine:h-7"
        >
          {item.label}
        </button>
      ))}
    </fieldset>
  );
}
