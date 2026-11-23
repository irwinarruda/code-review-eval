import type { ScoreDTO } from '~/contracts/http/results/site';

export type RankedScore = ScoreDTO & {
  rank?: number;
};

export function rankScores(scores: ScoreDTO[]): RankedScore[] {
  const sorted = [...scores].sort(
    (first, second) =>
      compareMetric(first.f1, second.f1) ||
      compareMetric(first.precision, second.precision) ||
      compareMetric(first.recall, second.recall) ||
      first.contestant.localeCompare(second.contestant)
  );
  return sorted.map((score, index) => ({ ...score, rank: score.f1 === undefined ? undefined : index + 1 }));
}

function compareMetric(first: number | undefined, second: number | undefined) {
  return (second ?? -1) - (first ?? -1);
}
