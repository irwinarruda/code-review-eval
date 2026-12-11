import { EfficiencyAxis, resourceValue } from '~/client/modules/results/parsers/EfficiencyChart';
import { ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import { compareEfforts } from '~/client/shared/utils/Effort';
import type { ScoreDTO } from '~/contracts/http/results/site';
import type { ValueOf } from '~/domain/shared/value-of';

export const RankMetric = { ...ScoreMetric, ...EfficiencyAxis } as const;
export type RankMetric = ValueOf<typeof RankMetric>;

export const RankingText: Record<RankMetric, string> = {
  [RankMetric.F1]: 'F1',
  [RankMetric.Precision]: 'precision',
  [RankMetric.Recall]: 'recall',
  [RankMetric.Time]: 'minutes per run, fastest first',
  [RankMetric.Tokens]: 'tokens per run, fewest first',
  [RankMetric.Cost]: 'cost per run, cheapest first',
};

export const BestEffort = 'best';

export type ScoreFilter = {
  harness?: string;
  effort?: string;
};

export type RankedScore = ScoreDTO & {
  rank?: number;
};

const ScoreMetrics: string[] = Object.values(ScoreMetric);

export function rankValue(score: ScoreDTO, metric: RankMetric) {
  if (metric === RankMetric.F1 || metric === RankMetric.Precision || metric === RankMetric.Recall) {
    return score[metric];
  }
  return resourceValue(score, metric);
}

export function isHigherBetter(metric: RankMetric) {
  return ScoreMetrics.includes(metric);
}

export function rankScores(scores: ScoreDTO[], metric: RankMetric = RankMetric.F1): RankedScore[] {
  const sorted = [...scores].sort(
    (first, second) =>
      compareRankValue(rankValue(first, metric), rankValue(second, metric), isHigherBetter(metric)) ||
      compareQuality(first, second) ||
      first.contestant.localeCompare(second.contestant)
  );
  return sorted.map((score, index) => ({
    ...score,
    rank: rankValue(score, metric) === undefined ? undefined : index + 1,
  }));
}

export function filterScores(scores: ScoreDTO[], filter: ScoreFilter) {
  const ofHarness = scores.filter((score) => filter.harness === undefined || score.harness === filter.harness);
  if (filter.effort === BestEffort) {
    return bestEffortScores(ofHarness);
  }
  return ofHarness.filter((score) => filter.effort === undefined || score.effort === filter.effort);
}

export function bestEffortScores(scores: ScoreDTO[]) {
  const best = new Map<string, ScoreDTO>();
  const fromBest = [...scores].sort(
    (first, second) => compareQuality(first, second) || compareEfforts(first.effort, second.effort)
  );
  for (const score of fromBest) {
    const model = `${score.harness}:${score.model}`;
    if (!best.has(model)) {
      best.set(model, score);
    }
  }
  return [...best.values()];
}

export function scoreHarnesses(scores: ScoreDTO[]) {
  return [...new Set(scores.map((score) => score.harness))];
}

export function scoreEfforts(scores: ScoreDTO[]) {
  return [...new Set(scores.map((score) => score.effort).filter((effort) => effort !== ''))].sort(compareEfforts);
}

function compareRankValue(first: number | undefined, second: number | undefined, higherFirst: boolean) {
  if (higherFirst) {
    return compareMetric(first, second);
  }
  return (first ?? Number.POSITIVE_INFINITY) - (second ?? Number.POSITIVE_INFINITY) || 0;
}

function compareQuality(first: ScoreDTO, second: ScoreDTO) {
  return (
    compareMetric(first.f1, second.f1) ||
    compareMetric(first.precision, second.precision) ||
    compareMetric(first.recall, second.recall)
  );
}

function compareMetric(first: number | undefined, second: number | undefined) {
  return (second ?? -1) - (first ?? -1);
}
