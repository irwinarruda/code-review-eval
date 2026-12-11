import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { compareEfforts } from '~/client/shared/utils/Effort';
import { formatDay, formatMinute } from '~/client/shared/utils/Format';
import type { HistoryEntryDTO } from '~/contracts/http/results/site';
import type { ValueOf } from '~/domain/shared/value-of';

export const ScoreMetric = {
  F1: 'f1',
  Precision: 'precision',
  Recall: 'recall',
} as const;
export type ScoreMetric = ValueOf<typeof ScoreMetric>;

export type HistorySeries = {
  slug: string;
  modelKey: string;
  color: string;
  dash?: string;
};

export type HistoryPoint = {
  at: string;
  label: string;
  changes: number;
  runs: number;
  values: Record<string, number | undefined>;
};

const SeriesColors = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
  'var(--chart-6)',
  'var(--chart-7)',
];
const OverflowColor = 'var(--muted-foreground)';
const EffortDashes: Record<string, string> = {
  low: '2 5',
  medium: '7 4',
  xhigh: '14 4',
  max: '14 4 2 4',
};

export function modelKeyOf(slug: string, index: ContestantIndex) {
  const info = index[slug];
  return info ? `${info.harness}:${info.model}` : slug;
}

export function effortDash(effort?: string) {
  return effort ? EffortDashes[effort] : undefined;
}

export function modelColors(slugsInOrder: string[], index: ContestantIndex) {
  const keys = [...new Set(slugsInOrder.map((slug) => modelKeyOf(slug, index)))];
  return new Map(keys.map((key, position) => [key, SeriesColors[position] ?? OverflowColor]));
}

export function historySlugs(history: HistoryEntryDTO[]) {
  const slugs: string[] = [];
  for (const entry of sortHistory(history)) {
    const added = entry.scores.map((score) => score.contestant).filter((slug) => !slugs.includes(slug));
    slugs.push(...added.sort());
  }
  return slugs;
}

export function historySeries(history: HistoryEntryDTO[], index: ContestantIndex = {}): HistorySeries[] {
  const slugs = historySlugs(history);
  const colors = modelColors(slugs, index);
  return slugs.map((slug) => {
    const modelKey = modelKeyOf(slug, index);
    return { slug, modelKey, color: colors.get(modelKey) ?? OverflowColor, dash: effortDash(index[slug]?.effort) };
  });
}

export function groupSeriesByModel(series: HistorySeries[], index: ContestantIndex) {
  const models = [...new Set(series.map((item) => item.modelKey))];
  return [...series].sort(
    (first, second) =>
      models.indexOf(first.modelKey) - models.indexOf(second.modelKey) ||
      compareEfforts(index[first.slug]?.effort ?? '', index[second.slug]?.effort ?? '')
  );
}

export function historyPoints(history: HistoryEntryDTO[], metric: ScoreMetric): HistoryPoint[] {
  const sorted = sortHistory(history).filter((entry) => entry.scores.some((score) => score[metric] !== undefined));
  const days = sorted.map((entry) => formatDay(entry.at));
  return sorted.map((entry, index) => ({
    at: entry.at,
    label: days.filter((day) => day === days[index]).length > 1 ? formatMinute(entry.at) : (days[index] ?? entry.at),
    changes: entry.changes,
    runs: entry.runs,
    values: Object.fromEntries(entry.scores.map((score) => [score.contestant, score[metric]])),
  }));
}

function sortHistory(history: HistoryEntryDTO[]) {
  return [...history].sort((first, second) => first.at.localeCompare(second.at));
}
