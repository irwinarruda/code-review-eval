import {
  BenchStateResponseDTO,
  JobDTO,
  PullRequestDTO,
  type PullRequestPipelineDTO,
  RunDetailResponseDTO,
} from '~/contracts/http/bench/bench';
import { type SiteChange, toChangeRun } from '~/contracts/http/results/site-mapper';
import type { Job } from '~/domain/bench/job';
import type { PullRequest } from '~/domain/dataset/pull-request';
import { isJudged } from '~/domain/results/score';
import { type Agent, agentSlug, contestantsOf, type ModelOption } from '~/domain/reviews/agent';
import { enrichUsageCost } from '~/domain/reviews/pricing';
import { isScored, type Run } from '~/domain/reviews/run';
import type { Step } from '~/domain/reviews/thread';
import { sumUsage } from '~/domain/reviews/usage';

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

function toPullRequestPipeline(change: SiteChange, council: string[]): PullRequestPipelineDTO {
  const scoredRuns = change.runs.filter(isScored);
  const clustered = new Set(change.clusters.flatMap((cluster) => cluster.findings));
  const unclusteredFindings = scoredRuns
    .flatMap((run) => run.findings)
    .filter((finding) => !clustered.has(finding.id)).length;
  const total = change.clusters.length;
  const judgeRuns = change.judgeRuns ?? [];
  const judges = council.map((judge) => {
    const voted = change.clusters.filter((cluster) => change.votes[cluster.id]?.[judge] !== undefined).length;
    const own = judgeRuns.filter((run) => run.judge === judge);
    const usage = sumUsage(own.map((run) => enrichUsageCost(run.agent.model, run.usage)));
    return {
      judge,
      voted,
      total,
      batches: own.length,
      durationMs: own.length > 0 ? own.reduce((sum, run) => sum + run.durationMs, 0) : undefined,
      totalTokens: usage.totalTokens,
      costUsd: usage.costUsd,
    };
  });
  return {
    pr: change.pr.id,
    clusters: total,
    unclusteredFindings,
    isScored:
      scoredRuns.length > 0 &&
      isJudged({ id: change.pr.id, runs: scoredRuns, clusters: change.clusters, votes: change.votes }, council),
    judges,
  };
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
    mode: job.mode,
    judges: job.judges,
    tasks: job.tasks,
  });
}

export function toBenchStateResponse(state: BenchState): BenchStateResponseDTO {
  const council = state.benchmark.council.map(agentSlug);
  return BenchStateResponseDTO.parse({
    benchmarkVersion: state.benchmark.version,
    pullRequests: state.changes.map((change) => toPullRequestResponse(change.pr)),
    pullRequestStates: state.changes.map((change) => toPullRequestPipeline(change, council)),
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
