import type { BenchRunDTO } from '~/contracts/http/bench/bench';
import { isFailedReview } from '~/domain/reviews/run';

export type RunPlan = {
  requested: number;
  toStart: number;
  toSkip: number;
  failed: number;
};

export function runKey(pr: string, contestant: string, trial: number) {
  return `${pr}\n${contestant}\n${trial}`;
}

export function planRuns(
  pullRequests: string[],
  contestants: string[],
  trials: number,
  runs: BenchRunDTO[],
  retryFailed = false
): RunPlan {
  const byKey = new Map(runs.map((run) => [runKey(run.pr, run.contestant, run.trial), run]));
  let toSkip = 0;
  let failed = 0;
  for (const pr of pullRequests) {
    for (const contestant of contestants) {
      for (let trial = 1; trial <= trials; trial += 1) {
        const existing = byKey.get(runKey(pr, contestant, trial));
        if (!existing) continue;
        const isFailed = isFailedReview(existing);
        if (isFailed) failed += 1;
        if (!retryFailed || !isFailed) toSkip += 1;
      }
    }
  }
  const requested = pullRequests.length * contestants.length * trials;
  return { requested, toStart: requested - toSkip, toSkip, failed };
}
