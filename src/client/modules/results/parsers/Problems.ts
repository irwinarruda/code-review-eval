import type { ProblemDTO } from '~/contracts/http/results/site';
import { Verdict } from '~/domain/judging/verdict';

const VerdictOrder: string[] = [Verdict.Fix, Verdict.Later, Verdict.Unsure, Verdict.Reject];

export function sortProblems(problems: ProblemDTO[]) {
  return [...problems].sort((first, second) => verdictPosition(first) - verdictPosition(second));
}

function verdictPosition(problem: ProblemDTO) {
  const position = VerdictOrder.indexOf(problem.verdict ?? '');
  return position === -1 ? VerdictOrder.length : position;
}
