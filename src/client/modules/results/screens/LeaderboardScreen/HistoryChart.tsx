'use client';

import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  groupSeriesByModel,
  type HistoryPoint,
  type HistorySeries,
  historyPoints,
  historySeries,
  ScoreMetric,
} from '~/client/modules/results/parsers/HistoryChart';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import { type ContestantIndex, contestantName } from '~/client/shared/utils/Contestant';
import { formatMinute, formatPercent } from '~/client/shared/utils/Format';
import type { HistoryEntryDTO } from '~/contracts/http/results/site';
import { AxisTick, MetricToggle, metricLabel, ScaleTicks, SeriesKey } from './ChartParts';

const MaxDottedPoints = 14;

function HistoryReadout({
  index,
  point,
  series,
}: {
  index: ContestantIndex;
  point: HistoryPoint;
  series: HistorySeries[];
}) {
  const rows = series
    .filter((item) => point.values[item.slug] !== undefined)
    .sort((first, second) => (point.values[second.slug] ?? 0) - (point.values[first.slug] ?? 0));

  return (
    <div className="min-w-48 rounded-lg border border-border bg-popover px-3 py-2 text-popover-foreground shadow-lg shadow-scrim/20">
      <p className="m-0 font-medium text-foreground text-xs">{formatMinute(point.at)}</p>
      <p className="m-0 mb-1.5 text-muted-foreground text-xs">
        {point.changes} pull requests · {point.runs} runs
      </p>
      <ul className="m-0 list-none space-y-1 p-0">
        {rows.map((item) => (
          <li key={item.slug} className="flex items-center gap-2 text-xs">
            <SeriesKey color={item.color} dash={item.dash} />
            <span className="min-w-0 flex-1 truncate text-muted-foreground">{contestantName(item.slug, index)}</span>
            <span className="font-semibold text-foreground tabular-nums">{formatPercent(point.values[item.slug])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HistoryChart({ history, index }: { history: HistoryEntryDTO[]; index: ContestantIndex }) {
  const [metric, setMetric] = useState<ScoreMetric>(ScoreMetric.F1);
  const [pinnedSlug, setPinnedSlug] = useState<string>();
  const [hoveredSlug, setHoveredSlug] = useState<string>();
  const series = historySeries(history, index);
  const legend = groupSeriesByModel(series, index);
  const points = historyPoints(history, metric);
  const activeSlug = hoveredSlug ?? pinnedSlug;
  const hasDots = points.length <= MaxDottedPoints;

  function onSeriesPin(slug: string) {
    setPinnedSlug(pinnedSlug === slug ? undefined : slug);
  }

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3">
        <p className="m-0 text-muted-foreground text-sm">
          {metricLabel(metric)} after each published run of the benchmark. One colour per model; the line style is the
          effort.
          {points.length === 1 && ' (one so far)'}
        </p>
        <MetricToggle metric={metric} onChange={setMetric} />
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-x-1 gap-y-0.5 px-2.5 pt-2 pb-1">
        {legend.map((item) => (
          <li key={item.slug}>
            <button
              type="button"
              aria-pressed={pinnedSlug === item.slug}
              onClick={() => onSeriesPin(item.slug)}
              onMouseEnter={() => setHoveredSlug(item.slug)}
              onMouseLeave={() => setHoveredSlug(undefined)}
              onFocus={() => setHoveredSlug(item.slug)}
              onBlur={() => setHoveredSlug(undefined)}
              className={cn(
                'flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1.5 text-foreground text-xs outline-none transition-opacity hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:bg-muted pointer-fine:min-h-7',
                activeSlug && activeSlug !== item.slug && 'opacity-50'
              )}
            >
              <SeriesKey color={item.color} dash={item.dash} />
              {contestantName(item.slug, index)}
            </button>
          </li>
        ))}
      </ul>
      <div className="h-72 w-full px-1 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 12, right: 20, bottom: 4, left: 4 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="at"
              tickFormatter={(at: string) => points.find((point) => point.at === at)?.label ?? at}
              tick={AxisTick}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              padding={{ left: 28, right: 28 }}
              minTickGap={16}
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
                const point = points.find((item) => item.at === label);
                if (!active || !point) return undefined;
                return <HistoryReadout index={index} point={point} series={series} />;
              }}
            />
            {series.map((item) => {
              const isDimmed = activeSlug !== undefined && activeSlug !== item.slug;
              return (
                <Line
                  key={item.slug}
                  name={item.slug}
                  type="linear"
                  dataKey={(point: HistoryPoint) => point.values[item.slug]}
                  stroke={item.color}
                  strokeWidth={2}
                  strokeDasharray={item.dash}
                  strokeOpacity={isDimmed ? 0.2 : 1}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  dot={
                    hasDots && {
                      r: 4,
                      fill: item.color,
                      fillOpacity: isDimmed ? 0.2 : 1,
                      stroke: 'var(--card)',
                      strokeWidth: 2,
                      strokeDasharray: '0',
                    }
                  }
                  activeDot={{ r: 5, fill: item.color, stroke: 'var(--card)', strokeWidth: 2, strokeDasharray: '0' }}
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
              <TableHead>Published</TableHead>
              {series.map((item) => (
                <TableHead key={item.slug} className="text-right">
                  {contestantName(item.slug, index)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {points.map((point) => (
              <TableRow key={point.at}>
                <TableCell className="text-muted-foreground">{formatMinute(point.at)}</TableCell>
                {series.map((item) => (
                  <TableCell key={item.slug} className="text-right tabular-nums">
                    {formatPercent(point.values[item.slug])}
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
