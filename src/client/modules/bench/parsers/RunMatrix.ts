import type { BenchRunDTO, ContestantDTO, PullRequestDTO } from '~/contracts/http/bench/bench';

export type RunMatrixRow = {
  pullRequest: PullRequestDTO;
  cells: BenchRunDTO[][];
};

export type RunMatrix = {
  contestants: ContestantDTO[];
  rows: RunMatrixRow[];
};

export function buildRunMatrix(
  pullRequests: PullRequestDTO[],
  contestants: ContestantDTO[],
  runs: BenchRunDTO[]
): RunMatrix {
  const withRuns = contestants.filter((contestant) => runs.some((run) => run.contestant === contestant.slug));
  const rows = pullRequests
    .filter((pullRequest) => runs.some((run) => run.pr === pullRequest.id))
    .map((pullRequest) => ({
      pullRequest,
      cells: withRuns.map((contestant) =>
        runs
          .filter((run) => run.pr === pullRequest.id && run.contestant === contestant.slug)
          .sort((first, second) => first.trial - second.trial)
      ),
    }));
  return { contestants: withRuns, rows };
}

export function runPath(pr: string, contestant: string, trial: number) {
  return `/bench/runs/${[pr, contestant, String(trial)].map(encodeURIComponent).join('/')}`;
}
