import { historySlugs, modelColors, modelKeyOf, type ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import type { HistoryEntryDTO, ScoreDTO } from '~/contracts/http/results/site';
import type { ValueOf } from '~/domain/shared/value-of';

export const EfficiencyAxis = {
  Time: 'time',
  Tokens: 'tokens',
  Cost: 'cost',
} as const;
export type EfficiencyAxis = ValueOf<typeof EfficiencyAxis>;

export type EfficiencyPoint = {
  contestant: string;
  modelKey: string;
  harness: string;
  model: string;
  effort: string;
  color: string;
  x: number;
  y: number;
  f1?: number;
  precision?: number;
  recall?: number;
  minutesPerRun?: number;
  outputTokensPerRun?: number;
  totalTokensPerRun?: number;
  costUsdPerRun?: number;
  costBasis?: string;
  isFrontier: boolean;
};

export type EfficiencySeries = {
  key: string;
  harness: string;
  model: string;
  color: string;
  points: EfficiencyPoint[];
};

export type EfficiencyChartData = {
  series: EfficiencySeries[];
  points: EfficiencyPoint[];
  frontier: EfficiencyPoint[];
};

export function resourceValue(score: ScoreDTO, axis: EfficiencyAxis) {
  if (axis === EfficiencyAxis.Time) {
    return score.minutesPerRun;
  }
  if (axis === EfficiencyAxis.Tokens) {
    return score.totalTokensPerRun ?? score.outputTokensPerRun;
  }
  return score.costUsdPerRun;
}

export function paretoFrontier(points: EfficiencyPoint[]) {
  const ordered = [...points].sort((first, second) => first.x - second.x || second.y - first.y);
  const frontier: EfficiencyPoint[] = [];
  let bestY = -1;
  for (const point of ordered) {
    if (point.y > bestY) {
      frontier.push(point);
      bestY = point.y;
    }
  }
  return frontier;
}

export function efficiencyChart(
  scores: ScoreDTO[],
  history: HistoryEntryDTO[],
  index: ContestantIndex,
  metric: ScoreMetric,
  axis: EfficiencyAxis
): EfficiencyChartData {
  const order = [...historySlugs(history), ...scores.map((score) => score.contestant)];
  const colors = modelColors(order, index);
  const raw: EfficiencyPoint[] = [];
  for (const score of scores) {
    const x = resourceValue(score, axis);
    const y = score[metric];
    if (x === undefined || y === undefined) {
      continue;
    }
    const modelKey = modelKeyOf(score.contestant, index);
    raw.push({
      contestant: score.contestant,
      modelKey,
      harness: score.harness,
      model: score.model,
      effort: score.effort,
      color: colors.get(modelKey) ?? 'var(--muted-foreground)',
      x,
      y,
      f1: score.f1,
      precision: score.precision,
      recall: score.recall,
      minutesPerRun: score.minutesPerRun,
      outputTokensPerRun: score.outputTokensPerRun,
      totalTokensPerRun: score.totalTokensPerRun,
      costUsdPerRun: score.costUsdPerRun,
      costBasis: score.costBasis,
      isFrontier: false,
    });
  }
  const frontierSet = new Set(paretoFrontier(raw).map((point) => point.contestant));
  const points = raw.map((point) => ({ ...point, isFrontier: frontierSet.has(point.contestant) }));
  const frontier = paretoFrontier(points);
  const keys = [...new Set(points.map((point) => point.modelKey))];
  const series = keys.flatMap((key): EfficiencySeries[] => {
    const own = points.filter((point) => point.modelKey === key);
    const [first] = own;
    if (!first) {
      return [];
    }
    return [{ key, harness: first.harness, model: first.model, color: first.color, points: own }];
  });
  return { series, points, frontier };
}

export function hasEfficiencyData(scores: ScoreDTO[]) {
  return scores.some(
    (score) =>
      score.f1 !== undefined &&
      (score.minutesPerRun !== undefined ||
        score.totalTokensPerRun !== undefined ||
        score.outputTokensPerRun !== undefined ||
        score.costUsdPerRun !== undefined)
  );
}
