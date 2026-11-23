import { BenchStateResponseDTO, JobDTO, PullRequestDTO, RunDetailResponseDTO } from '~/contracts/http/bench/bench';
import { type SiteChange, toChangeRun } from '~/contracts/http/results/site-mapper';
import type { Job } from '~/domain/bench/job';
import type { PullRequest } from '~/domain/dataset/pull-request';
import { type Agent, agentSlug, contestantsOf, type ModelOption } from '~/domain/reviews/agent';
import type { Run } from '~/domain/reviews/run';
import type { Step } from '~/domain/reviews/thread';

type BenchState = {
  benchmark: {
    version: string;
    trials: number;
    models: ModelOption[];
    council: Agent[];
    inspector: Agent;
  };
  changes: SiteChange[];
  jobs: { job: Job; isRunning: boolean }[];
};

type RunDetail = {
  run: Run;
  review?: string;
  thread: Step[];
  change: SiteChange;
  council: string[];
};

export function toPullRequestResponse(pr: PullRequest): PullRequestDTO {
  return PullRequestDTO.parse({
    id: pr.id,
    repo: pr.repo,
    number: pr.number,
    title: pr.title,
    url: `https://github.com/${pr.repo}/pull/${pr.number}`,
    additions: pr.additions,
    deletions: pr.deletions,
    head: pr.head,
    pinSource: pr.pinSource,
  });
}

export function toJobResponse(job: Job, isRunning: boolean): JobDTO {
  return JobDTO.parse({
    id: job.id,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    error: job.error,
    isRunning,
    pullRequests: job.pullRequests,
    contestants: job.contestants,
    trials: job.trials,
    tasks: job.tasks,
  });
}

export function toBenchStateResponse(state: BenchState): BenchStateResponseDTO {
  const council = state.benchmark.council.map(agentSlug);
  return BenchStateResponseDTO.parse({
    benchmarkVersion: state.benchmark.version,
    pullRequests: state.changes.map((change) => toPullRequestResponse(change.pr)),
    models: state.benchmark.models,
    contestants: contestantsOf(state.benchmark.models).map((agent) => ({ slug: agentSlug(agent), ...agent })),
    council,
    inspector: agentSlug(state.benchmark.inspector),
    agents: [...state.benchmark.council, state.benchmark.inspector].map((agent) => ({
      slug: agentSlug(agent),
      ...agent,
    })),
    trials: state.benchmark.trials,
    runs: state.changes.flatMap((change) =>
      change.runs.map((run) => ({ pr: change.pr.id, ...toChangeRun(run, change, council) }))
    ),
    jobs: state.jobs.map((entry) => toJobResponse(entry.job, entry.isRunning)),
  });
}

export function toRunDetailResponse(detail: RunDetail): RunDetailResponseDTO {
  return RunDetailResponseDTO.parse({
    run: { pr: detail.run.pr, ...toChangeRun(detail.run, detail.change, detail.council) },
    review: detail.review,
    thread: detail.thread.map((step) => ({ ...step })),
  });
}
