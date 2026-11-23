import { historySlugs, modelColors, modelKeyOf, type ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { compareEfforts } from '~/client/shared/utils/Effort';
import type { HistoryEntryDTO, ScoreDTO } from '~/contracts/http/results/site';

export type EffortSeries = {
  key: string;
  harness: string;
  model: string;
  color: string;
  efforts: number;
};

export type EffortPoint = {
  effort: string;
  values: Record<string, number | undefined>;
};

export type EffortChartData = {
  series: EffortSeries[];
  points: EffortPoint[];
};

export function effortChart(
  scores: ScoreDTO[],
  history: HistoryEntryDTO[],
  index: ContestantIndex,
  metric: ScoreMetric
): EffortChartData {
  const scored = scores.filter((score) => score.effort !== '' && score[metric] !== undefined);
  const order = [...historySlugs(history), ...scores.map((score) => score.contestant)];
  const colors = modelColors(order, index);
  const keys = [...new Set(scored.map((score) => modelKeyOf(score.contestant, index)))];
  const series = keys.flatMap((key): EffortSeries[] => {
    const own = scored.filter((score) => modelKeyOf(score.contestant, index) === key);
    const [first] = own;
    if (!first) return [];
    return [{ key, harness: first.harness, model: first.model, color: colors.get(key) ?? '', efforts: own.length }];
  });
  const efforts = [...new Set(scored.map((score) => score.effort))].sort(compareEfforts);
  const points = efforts.map((effort) => ({
    effort,
    values: Object.fromEntries(
      scored
        .filter((score) => score.effort === effort)
        .map((score) => [modelKeyOf(score.contestant, index), score[metric]])
    ),
  }));
  return { series, points };
}

export function hasEffortComparison(data: EffortChartData) {
  return data.series.some((item) => item.efforts > 1);
}
