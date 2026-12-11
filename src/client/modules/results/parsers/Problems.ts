import type { ChangeDTO, ProblemDTO } from '~/contracts/http/results/site';
import { Verdict } from '~/domain/judging/verdict';

export const Disputed = 'disputed';

const VerdictOrder: string[] = [Verdict.Fix, Verdict.Later, Disputed, Verdict.Unsure, Verdict.Reject];

export type VotePattern = {
  votes: string[];
  verdict: string;
  problems: number;
};

export function councilVerdict(problem: ProblemDTO) {
  const isSplit = new Set(problem.votes.map((vote) => vote.verdict)).size > 1;
  return problem.verdict === Verdict.Unsure && isSplit ? Disputed : problem.verdict;
}

export function sortProblems(problems: ProblemDTO[]) {
  return [...problems].sort((first, second) => verdictPosition(first) - verdictPosition(second));
}

export function votePatterns(changes: ChangeDTO[], council: string[]): VotePattern[] {
  const patterns = new Map<string, VotePattern>();
  for (const problem of changes.flatMap((change) => change.problems)) {
    const votes = council.map((judge) => problem.votes.find((vote) => vote.judge === judge)?.verdict);
    const verdict = councilVerdict(problem);
    if (verdict === undefined || votes.some((vote) => vote === undefined)) {
      continue;
    }
    const key = votes.join('/');
    const known = patterns.get(key) ?? { votes: votes as string[], verdict, problems: 0 };
    patterns.set(key, { ...known, problems: known.problems + 1 });
  }
  return [...patterns.values()].sort(
    (first, second) =>
      second.problems - first.problems || VerdictOrder.indexOf(first.verdict) - VerdictOrder.indexOf(second.verdict)
  );
}

function verdictPosition(problem: ProblemDTO) {
  const position = VerdictOrder.indexOf(councilVerdict(problem) ?? '');
  return position === -1 ? VerdictOrder.length : position;
}
