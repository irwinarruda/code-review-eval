import type { ScoreDTO } from '~/contracts/http/results/site';
import type { ValueOf } from '~/domain/shared/value-of';

export const IssueOutcome = {
  Confirmed: 'confirmed',
  Disputed: 'disputed',
  Later: 'later',
  Rejected: 'rejected',
  Repeated: 'repeated',
} as const;
export type IssueOutcome = ValueOf<typeof IssueOutcome>;

export const IssueOutcomeOrder: IssueOutcome[] = [
  IssueOutcome.Confirmed,
  IssueOutcome.Disputed,
  IssueOutcome.Later,
  IssueOutcome.Rejected,
  IssueOutcome.Repeated,
];

export const IssueOutcomeLabels: Record<IssueOutcome, string> = {
  [IssueOutcome.Confirmed]: 'confirmed',
  [IssueOutcome.Disputed]: 'disputed',
  [IssueOutcome.Later]: 'later',
  [IssueOutcome.Rejected]: 'rejected',
  [IssueOutcome.Repeated]: 'repeated',
};

export type IssueOutcomeSegment = {
  outcome: IssueOutcome;
  count: number;
  perRun: number;
};

export type IssueOutcomes = {
  segments: IssueOutcomeSegment[];
  issues: number;
  findable: number;
  issuesPerRun: number;
  findablePerRun: number;
};

export function issueOutcomes(score: ScoreDTO): IssueOutcomes {
  const runs = Math.max(score.runs, 1);
  const counts: Record<IssueOutcome, number> = {
    [IssueOutcome.Confirmed]: score.confirmed,
    [IssueOutcome.Disputed]: score.unsure,
    [IssueOutcome.Later]: score.later,
    [IssueOutcome.Rejected]: score.rejected,
    [IssueOutcome.Repeated]: Math.max(0, score.issues - score.confirmed - score.unsure - score.later - score.rejected),
  };
  return {
    segments: IssueOutcomeOrder.filter((outcome) => counts[outcome] > 0).map((outcome) => ({
      outcome,
      count: counts[outcome],
      perRun: counts[outcome] / runs,
    })),
    issues: score.issues,
    findable: score.findable,
    issuesPerRun: score.issues / runs,
    findablePerRun: score.findable / runs,
  };
}

export function issueOutcomeScale(scores: ScoreDTO[]) {
  const widest = scores.map(issueOutcomes).map((item) => Math.max(item.issuesPerRun, item.findablePerRun));
  return Math.max(1, ...widest);
}

export function issueOutcomeSummary(outcomes: IssueOutcomes) {
  return outcomes.segments.map((segment) => `${segment.count} ${IssueOutcomeLabels[segment.outcome]}`).join(' · ');
}
