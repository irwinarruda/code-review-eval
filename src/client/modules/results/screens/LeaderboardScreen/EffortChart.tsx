'use client';

import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  type EffortPoint,
  type EffortSeries,
  effortChart,
  hasEffortComparison,
} from '~/client/modules/results/parsers/EffortChart';
import { ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import { type ContestantIndex, modelName } from '~/client/shared/utils/Contestant';
import { formatPercent } from '~/client/shared/utils/Format';
import type { HistoryEntryDTO, ScoreDTO } from '~/contracts/http/results/site';
import { AxisTick, MetricToggle, metricLabel, ScaleTicks, SeriesKey } from './ChartParts';

function EffortReadout({ point, series }: { point: EffortPoint; series: EffortSeries[] }) {
  const rows = series
    .filter((item) => point.values[item.key] !== undefined)
    .sort((first, second) => (point.values[second.key] ?? 0) - (point.values[first.key] ?? 0));

  return (
    <div className="min-w-44 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg shadow-scrim/20">
      <p className="m-0 mb-1.5 font-medium text-foreground text-xs">{point.effort} effort</p>
      <ul className="m-0 list-none space-y-1 p-0">
        {rows.map((item) => (
          <li key={item.key} className="flex items-center gap-2 text-xs">
            <SeriesKey color={item.color} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{modelName(item.model).name}</span>
            <span className="font-semibold text-foreground tabular-nums">{formatPercent(point.values[item.key])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function EffortChart({
  history,
  index,
  scores,
}: {
  history: HistoryEntryDTO[];
  index: ContestantIndex;
  scores: ScoreDTO[];
}) {
  const [metric, setMetric] = useState<ScoreMetric>(ScoreMetric.F1);
  const [pinnedKey, setPinnedKey] = useState<string>();
  const [hoveredKey, setHoveredKey] = useState<string>();
  const data = effortChart(scores, history, index, metric);
  const activeKey = hoveredKey ?? pinnedKey;
  if (!hasEffortComparison(data)) return undefined;

  function onSeriesPin(key: string) {
    setPinnedKey(pinnedKey === key ? undefined : key);
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <p className="m-0 text-muted-foreground text-sm">
          {metricLabel(metric)} of each model at every effort it was benched at, in the latest scores.
        </p>
        <MetricToggle metric={metric} onChange={setMetric} />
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
      <div className="h-64 w-full px-1 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data.points} margin={{ top: 12, right: 20, bottom: 4, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="effort"
              tick={AxisTick}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              padding={{ left: 40, right: 40 }}
            />
            <YAxis
              domain={[0, 1]}
              ticks={ScaleTicks}
              tickFormatter={(value: number) => `${Math.round(value * 100)}%`}
              tick={AxisTick}
              tickLine={false}
              axisLine={false}
              width={44}
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: 'var(--faint)', strokeWidth: 1 }}
              content={({ active, label }) => {
                const point = data.points.find((item) => item.effort === label);
                if (!active || !point) return undefined;
                return <EffortReadout point={point} series={data.series} />;
              }}
            />
            {data.series.map((item) => {
              const isDimmed = activeKey !== undefined && activeKey !== item.key;
              return (
                <Line
                  key={item.key}
                  name={item.key}
                  type="linear"
                  dataKey={(point: EffortPoint) => point.values[item.key]}
                  connectNulls
                  stroke={item.color}
                  strokeWidth={2}
                  strokeOpacity={isDimmed ? 0.2 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  dot={{
                    r: 4,
                    fill: item.color,
                    fillOpacity: isDimmed ? 0.2 : 1,
                    stroke: 'var(--card)',
                    strokeWidth: 2,
                  }}
                  activeDot={{ r: 5, fill: item.color, stroke: 'var(--card)', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              );
            })}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="border-border border-t">
        <summary className="flex min-h-11 cursor-pointer items-center px-4 text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:min-h-9">
          Show these numbers as a table
        </summary>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Model</TableHead>
              {data.points.map((point) => (
                <TableHead key={point.effort} className="text-right">
                  {point.effort}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.series.map((item) => (
              <TableRow key={item.key}>
                <TableCell className="text-foreground">{modelName(item.model).name}</TableCell>
                {data.points.map((point) => (
                  <TableCell key={point.effort} className="text-right tabular-nums">
                    {formatPercent(point.values[item.key])}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </details>
    </div>
  );
}
