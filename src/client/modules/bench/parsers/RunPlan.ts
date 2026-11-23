import type { BenchRunDTO } from '~/contracts/http/bench/bench';

export type RunPlan = {
  requested: number;
  toStart: number;
  toSkip: number;
};

export function runKey(pr: string, contestant: string, trial: number) {
  return `${pr}\n${contestant}\n${trial}`;
}

export function planRuns(pullRequests: string[], contestants: string[], trials: number, runs: BenchRunDTO[]): RunPlan {
  const existing = new Set(runs.map((run) => runKey(run.pr, run.contestant, run.trial)));
  let toSkip = 0;
  for (const pr of pullRequests) {
    for (const contestant of contestants) {
      for (let trial = 1; trial <= trials; trial += 1) {
        if (existing.has(runKey(pr, contestant, trial))) toSkip += 1;
      }
    }
  }
  const requested = pullRequests.length * contestants.length * trials;
  return { requested, toStart: requested - toSkip, toSkip };
}
