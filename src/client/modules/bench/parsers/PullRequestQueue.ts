import type {
  BenchRunDTO,
  JobDTO,
  PullRequestDTO,
  PullRequestPipelineDTO,
  StartJobRequestDTO,
  TaskDTO,
} from '~/contracts/http/bench/bench';
import { JobMode, Stage, TaskStatus } from '~/domain/bench/job';
import { Integrity, isFailedReview, isRateLimitText } from '~/domain/reviews/run';
import type { ValueOf } from '~/domain/shared/value-of';

export const QueueItemStatus = {
  Running: 'running',
  Pending: 'pending',
  Clean: 'clean',
  RateLimited: 'rate-limited',
  Failed: 'failed',
  FormatError: 'format-error',
  NeedsInspect: 'needs-inspect',
  Suspicious: 'suspicious',
  Cheated: 'cheated',
} as const;
export type QueueItemStatus = ValueOf<typeof QueueItemStatus>;

export const JudgeLaneStatus = {
  Running: 'running',
  Pending: 'pending',
  Done: 'done',
  Partial: 'partial',
  Failed: 'failed',
  Waiting: 'waiting',
} as const;
export type JudgeLaneStatus = ValueOf<typeof JudgeLaneStatus>;

export type ReviewQueueItem = {
  key: string;
  pr: string;
  contestant: string;
  trial: number;
  status: QueueItemStatus;
  run?: BenchRunDTO;
  reviewTask?: TaskDTO;
  inspectTask?: TaskDTO;
  detail?: string;
};

export type JudgeQueueItem = {
  judge: string;
  status: JudgeLaneStatus;
  voted: number;
  total: number;
  batches: number;
  durationMs?: number;
  totalTokens?: number;
  costUsd?: number;
  task?: TaskDTO;
  detail?: string;
};

export type PullRequestQueue = {
  pullRequest: PullRequestDTO;
  reviews: ReviewQueueItem[];
  judges: JudgeQueueItem[];
  clusters: number;
  unclusteredFindings: number;
  isScored: boolean;
  cleanCount: number;
  failedCount: number;
  runningCount: number;
  pendingCount: number;
  needsInspectCount: number;
  hasResumeWork: boolean;
  hasAdversarialWork: boolean;
  hasJudgeVotes: boolean;
  clusterTask?: TaskDTO;
};

const StatusRank: Record<QueueItemStatus, number> = {
  [QueueItemStatus.Running]: 0,
  [QueueItemStatus.Pending]: 1,
  [QueueItemStatus.RateLimited]: 2,
  [QueueItemStatus.Failed]: 3,
  [QueueItemStatus.FormatError]: 4,
  [QueueItemStatus.NeedsInspect]: 5,
  [QueueItemStatus.Clean]: 6,
  [QueueItemStatus.Suspicious]: 7,
  [QueueItemStatus.Cheated]: 8,
};

function slotKey(contestant: string, trial: number) {
  return `${contestant}\n${trial}`;
}

function classifyReview(
  run: BenchRunDTO | undefined,
  activeReview: TaskDTO | undefined,
  activeInspect: TaskDTO | undefined,
  latestReview: TaskDTO | undefined,
  latestInspect: TaskDTO | undefined
): { status: QueueItemStatus; detail?: string } {
  if (activeReview?.status === TaskStatus.Running) {
    return { status: QueueItemStatus.Running, detail: activeReview.detail ?? 'Running code review' };
  }
  if (activeInspect?.status === TaskStatus.Running) {
    return { status: QueueItemStatus.Running, detail: 'Inspecting thread' };
  }
  if (activeReview?.status === TaskStatus.Pending || activeInspect?.status === TaskStatus.Pending) {
    return {
      status: QueueItemStatus.Pending,
      detail: activeReview ? 'Queued for review' : 'Queued for inspection',
    };
  }
  if (run) {
    if (run.failureReason) {
      return {
        status: isRateLimitText(run.failureReason) ? QueueItemStatus.RateLimited : QueueItemStatus.Failed,
        detail: run.failureReason,
      };
    }
    if (run.exitCode !== undefined && run.exitCode !== 0) {
      return {
        status: isRateLimitText(latestReview?.detail) ? QueueItemStatus.RateLimited : QueueItemStatus.Failed,
        detail: latestReview?.detail ?? `Exited with code ${run.exitCode}`,
      };
    }
    if (run.formatError) {
      return {
        status: isRateLimitText(run.formatError) ? QueueItemStatus.RateLimited : QueueItemStatus.FormatError,
        detail: run.formatError,
      };
    }
    if (!run.integrity) {
      return {
        status: QueueItemStatus.NeedsInspect,
        detail: latestInspect?.status === TaskStatus.Failed ? latestInspect.detail : 'Inspection pending',
      };
    }
    if (run.integrity === Integrity.Cheated) {
      return { status: QueueItemStatus.Cheated, detail: run.integrityEvidence };
    }
    if (run.integrity === Integrity.Suspicious) {
      return { status: QueueItemStatus.Suspicious, detail: run.integrityEvidence };
    }
    return { status: QueueItemStatus.Clean };
  }
  const detail = latestReview?.detail ?? 'Interrupted before saving review';
  return {
    status: isRateLimitText(detail) ? QueueItemStatus.RateLimited : QueueItemStatus.Failed,
    detail,
  };
}

function classifyJudge(
  voted: number,
  total: number,
  unclusteredFindings: number,
  activeTask: TaskDTO | undefined,
  latestTask: TaskDTO | undefined
): { status: JudgeLaneStatus; detail?: string } {
  if (activeTask?.status === TaskStatus.Running) {
    return { status: JudgeLaneStatus.Running, detail: activeTask.detail ?? 'Adversarial verification in progress' };
  }
  if (activeTask?.status === TaskStatus.Pending) {
    return { status: JudgeLaneStatus.Pending, detail: 'Queued for adversarial check' };
  }
  if (total > 0 && voted >= total && unclusteredFindings === 0) {
    return { status: JudgeLaneStatus.Done };
  }
  if (latestTask?.status === TaskStatus.Failed) {
    return { status: JudgeLaneStatus.Failed, detail: latestTask.detail };
  }
  if (voted > 0 && voted < total) {
    return { status: JudgeLaneStatus.Partial, detail: `${total - voted} clusters remaining` };
  }
  return { status: JudgeLaneStatus.Waiting };
}

export function buildPullRequestQueues(
  pullRequests: PullRequestDTO[],
  pullRequestStates: PullRequestPipelineDTO[],
  runs: BenchRunDTO[],
  jobs: JobDTO[],
  council: string[]
): PullRequestQueue[] {
  const activeJob = jobs.find((job) => job.isRunning);
  const stateByPr = new Map(pullRequestStates.map((state) => [state.pr, state]));

  return pullRequests.map((pullRequest) => {
    const pr = pullRequest.id;
    const prRuns = runs.filter((run) => run.pr === pr);
    const runBySlot = new Map(prRuns.map((run) => [slotKey(run.contestant, run.trial), run]));

    const activeReviews = new Map<string, TaskDTO>();
    const activeInspects = new Map<string, TaskDTO>();
    const activeJudges = new Map<string, TaskDTO>();
    let activeCluster: TaskDTO | undefined;
    for (const task of activeJob?.tasks ?? []) {
      if (task.pr !== pr) continue;
      if (task.stage === Stage.Review && task.agent && task.trial) {
        activeReviews.set(slotKey(task.agent, task.trial), task);
      } else if (task.stage === Stage.Inspect && task.agent && task.trial) {
        activeInspects.set(slotKey(task.agent, task.trial), task);
      } else if (task.stage === Stage.Judge && task.agent) {
        activeJudges.set(task.agent, task);
      } else if (task.stage === Stage.Cluster) {
        activeCluster = task;
      }
    }

    const latestReviews = new Map<string, TaskDTO>();
    const latestInspects = new Map<string, TaskDTO>();
    const latestJudges = new Map<string, TaskDTO>();
    let latestCluster: TaskDTO | undefined;
    for (const job of jobs) {
      for (const task of job.tasks) {
        if (task.pr !== pr) continue;
        if (task.stage === Stage.Review && task.agent && task.trial) {
          const key = slotKey(task.agent, task.trial);
          if (!latestReviews.has(key)) latestReviews.set(key, task);
        } else if (task.stage === Stage.Inspect && task.agent && task.trial) {
          const key = slotKey(task.agent, task.trial);
          if (!latestInspects.has(key)) latestInspects.set(key, task);
        } else if (task.stage === Stage.Judge && task.agent) {
          if (!latestJudges.has(task.agent)) latestJudges.set(task.agent, task);
        } else if (task.stage === Stage.Cluster && !latestCluster) {
          latestCluster = task;
        }
      }
    }

    const slots = new Set<string>([...runBySlot.keys(), ...activeReviews.keys(), ...activeInspects.keys()]);
    for (const [key, task] of latestReviews) {
      if (task.status === TaskStatus.Failed && !runBySlot.has(key)) {
        slots.add(key);
      }
    }

    const reviews: ReviewQueueItem[] = [...slots]
      .map((key) => {
        const [contestant = '', trialText = '1'] = key.split('\n');
        const trial = Number(trialText);
        const run = runBySlot.get(key);
        const activeReview = activeReviews.get(key);
        const activeInspect = activeInspects.get(key);
        const latestReview = latestReviews.get(key);
        const latestInspect = latestInspects.get(key);
        const classified = classifyReview(run, activeReview, activeInspect, latestReview, latestInspect);
        return {
          key: `${pr}:${contestant}:${trial}`,
          pr,
          contestant,
          trial,
          status: classified.status,
          run,
          reviewTask: activeReview ?? latestReview,
          inspectTask: activeInspect ?? latestInspect,
          detail: classified.detail,
        };
      })
      .sort((first, second) => {
        const rank = StatusRank[first.status] - StatusRank[second.status];
        if (rank !== 0) return rank;
        const name = first.contestant.localeCompare(second.contestant);
        return name !== 0 ? name : first.trial - second.trial;
      });

    const pipeline = stateByPr.get(pr);
    const clusters = pipeline?.clusters ?? 0;
    const unclusteredFindings = pipeline?.unclusteredFindings ?? 0;
    const isScored = pipeline?.isScored ?? false;
    const judgeMetrics = new Map((pipeline?.judges ?? []).map((entry) => [entry.judge, entry]));

    const judges: JudgeQueueItem[] = council.map((judge) => {
      const metrics = judgeMetrics.get(judge);
      const voted = metrics?.voted ?? 0;
      const total = metrics?.total ?? clusters;
      const activeTask = activeJudges.get(judge);
      const latestTask = latestJudges.get(judge);
      const classified = classifyJudge(voted, total, unclusteredFindings, activeTask, latestTask);
      return {
        judge,
        status: classified.status,
        voted,
        total,
        batches: metrics?.batches ?? 0,
        durationMs: metrics?.durationMs,
        totalTokens: metrics?.totalTokens,
        costUsd: metrics?.costUsd,
        task: activeTask ?? latestTask,
        detail: classified.detail,
      };
    });

    const cleanCount = reviews.filter((item) => item.status === QueueItemStatus.Clean).length;
    const failedCount = reviews.filter(
      (item) =>
        item.status === QueueItemStatus.RateLimited ||
        item.status === QueueItemStatus.Failed ||
        item.status === QueueItemStatus.FormatError
    ).length;
    const runningCount = reviews.filter((item) => item.status === QueueItemStatus.Running).length;
    const pendingCount = reviews.filter((item) => item.status === QueueItemStatus.Pending).length;
    const needsInspectCount = reviews.filter((item) => item.status === QueueItemStatus.NeedsInspect).length;
    const hasScoredIssues = prRuns.some((run) => run.isScored && run.issues > 0);
    const hasAdversarialWork =
      cleanCount > 0 &&
      (unclusteredFindings > 0 ||
        (clusters === 0 && hasScoredIssues) ||
        judges.some((entry) => entry.total > 0 && entry.voted < entry.total) ||
        judges.some((entry) => entry.status === JudgeLaneStatus.Failed));
    const hasJudgeVotes = judges.some((entry) => entry.voted > 0 || entry.batches > 0);
    const hasResumeWork = failedCount > 0 || needsInspectCount > 0 || hasAdversarialWork;

    return {
      pullRequest,
      reviews,
      judges,
      clusters,
      unclusteredFindings,
      isScored,
      cleanCount,
      failedCount,
      runningCount,
      pendingCount,
      needsInspectCount,
      hasResumeWork,
      hasAdversarialWork,
      hasJudgeVotes,
      clusterTask: activeCluster ?? latestCluster,
    };
  });
}

export function nextTrialFor(runs: BenchRunDTO[], pr: string, contestant: string) {
  const max = runs
    .filter((run) => run.pr === pr && run.contestant === contestant)
    .reduce((highest, run) => Math.max(highest, run.trial), 0);
  return max + 1;
}

export function buildResumePullRequestJob(queue: PullRequestQueue): StartJobRequestDTO | undefined {
  const needsReviewOrInspect = queue.reviews.filter(
    (item) =>
      item.status === QueueItemStatus.RateLimited ||
      item.status === QueueItemStatus.Failed ||
      item.status === QueueItemStatus.FormatError ||
      item.status === QueueItemStatus.NeedsInspect
  );
  if (needsReviewOrInspect.length > 0) {
    const contestants = [...new Set(needsReviewOrInspect.map((item) => item.contestant))];
    const trials = needsReviewOrInspect.reduce((highest, item) => Math.max(highest, item.trial), 1);
    return {
      pullRequests: [queue.pullRequest.id],
      contestants,
      trials,
      mode: JobMode.Full,
      retryFailed: true,
    };
  }
  if (queue.hasAdversarialWork) {
    return {
      pullRequests: [queue.pullRequest.id],
      contestants: [],
      trials: 1,
      mode: JobMode.Judge,
    };
  }
  return undefined;
}

export function buildRestartReviewsJob(queue: PullRequestQueue): StartJobRequestDTO | undefined {
  const saved = queue.reviews.filter((item) => item.run !== undefined);
  const contestants = [...new Set(queue.reviews.map((item) => item.contestant))];
  if (contestants.length === 0) {
    return undefined;
  }
  const trials = queue.reviews.reduce((highest, item) => Math.max(highest, item.trial), 1);
  return {
    pullRequests: [queue.pullRequest.id],
    contestants,
    trials,
    mode: JobMode.Review,
    resetReviews: saved.map((item) => ({ pr: item.pr, contestant: item.contestant, trial: item.trial })),
  };
}

export function buildRestartSingleRunJob(
  pr: string,
  contestant: string,
  trial: number,
  mode: JobMode = JobMode.Review
): StartJobRequestDTO {
  return {
    pullRequests: [pr],
    contestants: [contestant],
    trials: trial,
    mode,
    resetReviews: [{ pr, contestant, trial }],
  };
}

export function buildAddTrialJob(
  pr: string,
  contestant: string,
  nextTrial: number,
  mode: JobMode = JobMode.Review
): StartJobRequestDTO {
  return {
    pullRequests: [pr],
    contestants: [contestant],
    trials: nextTrial,
    mode,
  };
}

export function buildAdversarialJob(
  pr: string,
  options: { judge?: string; restart?: boolean } = {}
): StartJobRequestDTO {
  return {
    pullRequests: [pr],
    contestants: [],
    trials: 1,
    mode: JobMode.Judge,
    judges: options.judge ? [options.judge] : undefined,
    resetJudges: options.restart ? [{ pr, judge: options.judge }] : undefined,
  };
}

export function buildResumeJob(job: JobDTO): StartJobRequestDTO {
  const mode = job.mode ?? (job.contestants.length === 0 ? JobMode.Judge : JobMode.Full);
  return {
    pullRequests: job.pullRequests,
    contestants: job.contestants,
    trials: job.trials,
    mode,
    judges: job.judges,
    retryFailed: mode !== JobMode.Judge ? true : undefined,
  };
}

export function canResumeJob(job: JobDTO) {
  if (job.isRunning) return false;
  if (job.error || !job.finishedAt) return true;
  return job.tasks.some((task) => task.status === TaskStatus.Failed || task.status === TaskStatus.Pending);
}

export function isFailedBenchRun(run: BenchRunDTO) {
  return isFailedReview(run);
}
