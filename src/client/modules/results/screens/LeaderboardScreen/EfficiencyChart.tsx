'use client';

import { useState } from 'react';
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts';
import {
  EfficiencyAxis,
  type EfficiencyPoint,
  efficiencyChart,
  hasEfficiencyData,
} from '~/client/modules/results/parsers/EfficiencyChart';
import { ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import { type ContestantIndex, contestantName, modelName } from '~/client/shared/utils/Contestant';
import { formatCompact, formatCost, formatPercent } from '~/client/shared/utils/Format';
import type { HistoryEntryDTO, ScoreDTO } from '~/contracts/http/results/site';
import { AxisTick, MetricToggle, metricLabel, ScaleTicks, SeriesKey } from './ChartParts';

const Axes = [
  { value: EfficiencyAxis.Time, label: 'Time' },
  { value: EfficiencyAxis.Tokens, label: 'Tokens' },
  { value: EfficiencyAxis.Cost, label: 'Cost' },
];

function formatAxisValue(axis: EfficiencyAxis, value: number) {
  if (axis === EfficiencyAxis.Time) {
    return `${value.toFixed(1)}m`;
  }
  if (axis === EfficiencyAxis.Tokens) {
    return formatCompact(value);
  }
  return formatCost(value);
}

function axisDescription(axis: EfficiencyAxis) {
  if (axis === EfficiencyAxis.Time) {
    return 'minutes per run';
  }
  if (axis === EfficiencyAxis.Tokens) {
    return 'tokens per run';
  }
  return 'USD per run';
}

function EfficiencyReadout({ index, point }: { index: ContestantIndex; point: EfficiencyPoint }) {
  return (
    <div className="min-w-48 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg shadow-scrim/20">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-medium text-foreground text-xs">{contestantName(point.contestant, index)}</span>
        {point.isFrontier && (
          <span className="rounded bg-brand-soft px-1.5 py-0.5 font-medium text-[10px] text-brand-text">Frontier</span>
        )}
      </div>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        <dt className="text-muted-foreground">F1</dt>
        <dd className="m-0 text-right font-semibold text-foreground tabular-nums">{formatPercent(point.f1)}</dd>
        <dt className="text-muted-foreground">Precision / Recall</dt>
        <dd className="m-0 text-right text-foreground tabular-nums">
          {formatPercent(point.precision)} / {formatPercent(point.recall)}
        </dd>
        <dt className="text-muted-foreground">Time / run</dt>
        <dd className="m-0 text-right text-foreground tabular-nums">
          {point.minutesPerRun === undefined ? '—' : `${point.minutesPerRun.toFixed(1)}m`}
        </dd>
        <dt className="text-muted-foreground">Tokens / run</dt>
        <dd className="m-0 text-right text-foreground tabular-nums">
          {formatCompact(point.totalTokensPerRun ?? point.outputTokensPerRun)}
        </dd>
        <dt className="text-muted-foreground">Cost / run</dt>
        <dd className="m-0 text-right text-foreground tabular-nums">
          {formatCost(point.costUsdPerRun)}
          {point.costBasis === 'estimated' && point.costUsdPerRun !== undefined ? ' (est.)' : ''}
        </dd>
      </dl>
    </div>
  );
}

export function EfficiencyChart({
  history,
  index,
  scores,
}: {
  history: HistoryEntryDTO[];
  index: ContestantIndex;
  scores: ScoreDTO[];
}) {
  const [metric, setMetric] = useState<ScoreMetric>(ScoreMetric.F1);
  const [axis, setAxis] = useState<EfficiencyAxis>(EfficiencyAxis.Cost);
  const [pinnedKey, setPinnedKey] = useState<string>();
  const [hoveredKey, setHoveredKey] = useState<string>();

  if (!hasEfficiencyData(scores)) {
    return undefined;
  }

  const data = efficiencyChart(scores, history, index, metric, axis);
  const activeKey = hoveredKey ?? pinnedKey;

  function onSeriesPin(key: string) {
    setPinnedKey(pinnedKey === key ? undefined : key);
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <p className="m-0 text-muted-foreground text-sm">
          {metricLabel(metric)} against {axisDescription(axis)}. Top-left is best; the dashed line marks the Pareto
          frontier.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <fieldset aria-label="Resource axis" className="m-0 flex rounded-lg border border-border bg-input/30 p-0.5">
            {Axes.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={axis === item.value}
                onClick={() => setAxis(item.value)}
                className="h-10 cursor-pointer rounded-md px-3 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-brand-soft aria-pressed:font-medium aria-pressed:text-brand-text pointer-fine:h-7"
              >
                {item.label}
              </button>
            ))}
          </fieldset>
          <MetricToggle metric={metric} onChange={setMetric} />
        </div>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-1 gap-y-0.5 px-2.5 pt-2 pb-1">
        {data.series.map((item) => (
          <li key={item.key}>
            <button
              type="button"
              aria-pressed={pinnedKey === item.key}
              onClick={() => onSeriesPin(item.key)}
              onMouseEnter={() => setHoveredKey(item.key)}
              onMouseLeave={() => setHoveredKey(undefined)}
              onFocus={() => setHoveredKey(item.key)}
              onBlur={() => setHoveredKey(undefined)}
              className={cn(
                'flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-foreground text-xs outline-none transition-opacity hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted pointer-fine:min-h-7',
                activeKey && activeKey !== item.key && 'opacity-50'
              )}
            >
              <SeriesKey color={item.color} />
              {modelName(item.model).name}
            </button>
          </li>
        ))}
      </ul>
      {data.points.length > 0 ? (
        <div className="h-72 w-full px-1 pb-2">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 14, right: 24, bottom: 8, left: 4 }}>
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="x"
                domain={['auto', 'auto']}
                tickFormatter={(value: number) => formatAxisValue(axis, value)}
                tick={AxisTick}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
              />
              <YAxis
                type="number"
                dataKey="y"
                domain={[0, 1]}
                ticks={ScaleTicks}
                tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
                tick={AxisTick}
                tickLine={false}
                axisLine={false}
                width={44}
              />
              <ZAxis range={[64, 64]} />
              <Tooltip
                isAnimationActive={false}
                cursor={{ stroke: 'var(--faint)', strokeWidth: 1, strokeDasharray: '3 3' }}
                content={({ active, payload }) => {
                  const point = payload?.[0]?.payload as EfficiencyPoint | undefined;
                  if (!active || !point) {
                    return undefined;
                  }
                  return <EfficiencyReadout index={index} point={point} />;
                }}
              />
              {data.frontier.length > 1 && (
                <Scatter
                  name="frontier"
                  data={data.frontier}
                  fill="none"
                  line={{ stroke: 'var(--muted-foreground)', strokeWidth: 1.5, strokeDasharray: '5 4' }}
                  lineType="joint"
                  shape={() => <g />}
                  legendType="none"
                  tooltipType="none"
                  isAnimationActive={false}
                />
              )}
              {data.series.map((item) => {
                const isDimmed = activeKey !== undefined && activeKey !== item.key;
                return (
                  <Scatter
                    key={item.key}
                    name={item.key}
                    data={item.points}
                    fill={item.color}
                    fillOpacity={isDimmed ? 0.2 : 0.92}
                    stroke="var(--card)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                );
              })}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="m-0 px-4 py-10 text-center text-muted-foreground text-sm">
          No {axisDescription(axis)} recorded for scored contestants yet.
        </p>
      )}
      <details className="border-border border-t">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:min-h-9">
          Show these numbers as a table
        </summary>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Contestant</TableHead>
              <TableHead className="text-right">{metricLabel(metric)}</TableHead>
              <TableHead className="text-right">Min / run</TableHead>
              <TableHead className="text-right">Tokens / run</TableHead>
              <TableHead className="text-right">Cost / run</TableHead>
              <TableHead className="text-right">Frontier</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.points.map((point) => (
              <TableRow key={point.contestant}>
                <TableCell className="text-foreground">{contestantName(point.contestant, index)}</TableCell>
                <TableCell className="text-right font-medium text-foreground tabular-nums">
                  {formatPercent(point.y)}
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {point.minutesPerRun === undefined ? '—' : point.minutesPerRun.toFixed(1)}
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {formatCompact(point.totalTokensPerRun ?? point.outputTokensPerRun)}
                </TableCell>
                <TableCell className="text-right text-muted-foreground tabular-nums">
                  {formatCost(point.costUsdPerRun)}
                </TableCell>
                <TableCell className="text-right text-muted-foreground">{point.isFrontier ? 'Yes' : '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  );
}
