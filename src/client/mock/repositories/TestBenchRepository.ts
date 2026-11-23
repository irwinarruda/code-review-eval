import {
  buildDemoJobs,
  buildJobTasks,
  demoAgents,
  demoContestants,
  demoCouncil,
  demoInspector,
  demoModels,
  demoPullRequests,
  demoReview,
  demoRuns,
  demoSite,
  demoThread,
} from '~/client/mock/db';
import type { BenchRepository } from '~/client/modules/bench/app/repositories/BenchRepository';
import { ApiError } from '~/client/shared/error/ApiError';
import type {
  AddPullRequestRequestDTO,
  BenchRunDTO,
  BenchStateResponseDTO,
  JobDTO,
  PullRequestDTO,
  PullRequestPipelineDTO,
  RunDetailResponseDTO,
  StartJobRequestDTO,
  TaskDTO,
} from '~/contracts/http/bench/bench';
import { JobMode, Stage, TaskStatus } from '~/domain/bench/job';
import { Integrity, isFailedReview } from '~/domain/reviews/run';

const AddPullRequestDelayMs = 1500;
const MissingPullRequestNumber = 404;

function initialPipelineStates(): PullRequestPipelineDTO[] {
  const problemsByPr = new Map(demoSite.changes.map((change) => [change.id, change.problems.length]));
  return demoPullRequests.map((pullRequest) => {
    const clusters = problemsByPr.get(pullRequest.id) ?? 0;
    const isPartial = pullRequest.id === 'favo-cli-31';
    return {
      pr: pullRequest.id,
      clusters,
      unclusteredFindings: pullRequest.id === 'the-chatbot-v2-127' ? 10 : 0,
      isScored: clusters > 0 && !isPartial,
      judges: demoCouncil.map((judge, index) => ({
        judge,
        voted: isPartial && index === demoCouncil.length - 1 ? Math.max(0, clusters - 1) : clusters,
        total: clusters,
        batches: clusters > 0 ? 1 : 0,
        durationMs: clusters > 0 ? (index + 2) * 90_000 : undefined,
        totalTokens: clusters > 0 ? (index + 2) * 45_000 : undefined,
        costUsd: clusters > 0 ? Number(((index + 1) * 0.42).toFixed(2)) : undefined,
      })),
    };
  });
}

export class TestBenchRepository implements BenchRepository {
  private pullRequests: PullRequestDTO[] = [...demoPullRequests];
  private pipelineStates: PullRequestPipelineDTO[] = initialPipelineStates();
  private runs: BenchRunDTO[] = [...demoRuns];
  private jobs: JobDTO[] = buildDemoJobs();
  private hasServedState = false;

  async getState(): Promise<BenchStateResponseDTO> {
    if (this.hasServedState) this.jobs = this.jobs.map((job) => this.advance(job));
    this.hasServedState = true;
    return structuredClone({
      pullRequests: this.pullRequests,
      pullRequestStates: this.pipelineStates,
      models: demoModels,
      contestants: demoContestants,
      council: demoCouncil,
      inspector: demoInspector,
      agents: demoAgents,
      trials: 1,
      runs: this.runs,
      jobs: this.jobs,
    });
  }

  async startJob(dto: StartJobRequestDTO): Promise<JobDTO> {
    const mode = dto.mode ?? JobMode.Full;
    for (const reset of dto.resetReviews ?? []) {
      this.runs = this.runs.filter(
        (run) => !(run.pr === reset.pr && run.contestant === reset.contestant && run.trial === reset.trial)
      );
    }
    if (dto.retryFailed) {
      this.runs = this.runs.filter(
        (run) =>
          !(
            dto.pullRequests.includes(run.pr) &&
            dto.contestants.includes(run.contestant) &&
            run.trial <= dto.trials &&
            isFailedReview(run)
          )
      );
    }
    for (const reset of dto.resetJudges ?? []) {
      this.pipelineStates = this.pipelineStates.map((state) => {
        if (state.pr !== reset.pr) return state;
        return {
          ...state,
          isScored: false,
          judges: state.judges.map((entry) =>
            !reset.judge || entry.judge === reset.judge
              ? { ...entry, voted: 0, batches: 0, durationMs: undefined, totalTokens: undefined, costUsd: undefined }
              : entry
          ),
        };
      });
    }
    const tasks = buildJobTasks(dto.pullRequests, dto.contestants, dto.trials, this.runs, mode, dto.judges);
    const job: JobDTO = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      startedAt: new Date().toISOString(),
      isRunning: true,
      pullRequests: dto.pullRequests,
      contestants: dto.contestants,
      trials: dto.trials,
      mode,
      judges: dto.judges,
      tasks,
    };
    this.jobs = [job, ...this.jobs];
    return structuredClone(job);
  }

  async stopJob(): Promise<JobDTO | undefined> {
    const running = this.jobs.find((job) => job.isRunning);
    if (!running) return undefined;
    const now = new Date().toISOString();
    const stopped: JobDTO = {
      ...running,
      isRunning: false,
      finishedAt: now,
      error: 'Stopped by user',
      tasks: running.tasks.map((task) =>
        task.status === TaskStatus.Running || task.status === TaskStatus.Pending
          ? {
              ...task,
              status: TaskStatus.Failed,
              detail: task.status === TaskStatus.Running ? 'stopped by user' : 'not run',
              finishedAt: now,
            }
          : task
      ),
    };
    this.jobs = this.jobs.map((job) => (job.id === stopped.id ? stopped : job));
    return structuredClone(stopped);
  }

  async addPullRequest(dto: AddPullRequestRequestDTO): Promise<PullRequestDTO> {
    await new Promise((resolve) => setTimeout(resolve, AddPullRequestDelayMs));
    if (dto.number === MissingPullRequestNumber) {
      throw new ApiError(`${dto.repo}#${dto.number} was not found on GitHub`, 404);
    }
    const name = dto.repo.split('/')[1] ?? dto.repo;
    const pullRequest: PullRequestDTO = {
      id: `${name}-${dto.number}`,
      repo: dto.repo,
      number: dto.number,
      title: `Demo pull request ${dto.repo}#${dto.number}`,
      url: `https://github.com/${dto.repo}/pull/${dto.number}`,
      additions: 120,
      deletions: 45,
      head: '0000000000000000000000000000000000000000',
    };
    this.pullRequests = [...this.pullRequests.filter((item) => item.id !== pullRequest.id), pullRequest];
    this.pipelineStates = [
      ...this.pipelineStates.filter((item) => item.pr !== pullRequest.id),
      {
        pr: pullRequest.id,
        clusters: 0,
        unclusteredFindings: 0,
        isScored: false,
        judges: demoCouncil.map((judge) => ({ judge, voted: 0, total: 0, batches: 0 })),
      },
    ];
    return structuredClone(pullRequest);
  }

  async getRun(pr: string, contestant: string, trial: number): Promise<RunDetailResponseDTO> {
    const run = this.runs.find((item) => item.pr === pr && item.contestant === contestant && item.trial === trial);
    if (!run) throw new ApiError(`No run for ${pr} ${contestant} trial ${trial}`, 404);
    return structuredClone({
      run,
      review: run.formatError ? 'I looked at the change and it seems fine overall.' : demoReview,
      thread: demoThread,
    });
  }

  async deleteRun(pr: string, contestant: string, trial: number): Promise<void> {
    const exists = this.runs.some((item) => item.pr === pr && item.contestant === contestant && item.trial === trial);
    if (!exists) throw new ApiError(`No run for ${pr} ${contestant} trial ${trial}`, 404);
    this.runs = this.runs.filter((item) => !(item.pr === pr && item.contestant === contestant && item.trial === trial));
  }

  private advance(job: JobDTO): JobDTO {
    if (!job.isRunning) return job;
    const now = new Date().toISOString();
    const running = job.tasks.find((task) => task.status === TaskStatus.Running);
    const next = job.tasks.find((task) => task.status === TaskStatus.Pending);
    const tasks = job.tasks.map((task) => {
      if (task === running) return { ...task, status: TaskStatus.Done, finishedAt: now, detail: this.finish(task) };
      if (task === next) return { ...task, status: TaskStatus.Running, startedAt: now };
      return task;
    });
    if (next) return { ...job, tasks };
    return { ...job, tasks, isRunning: false, finishedAt: now };
  }

  private finish(task: TaskDTO) {
    if (task.stage === Stage.Inspect && task.pr && task.agent && task.trial) {
      this.runs = this.runs.map((run) =>
        run.pr === task.pr && run.contestant === task.agent && run.trial === task.trial
          ? { ...run, integrity: Integrity.Clean }
          : run
      );
      return Integrity.Clean;
    }
    if (task.stage === Stage.Cluster && task.pr) {
      this.pipelineStates = this.pipelineStates.map((state) => {
        if (state.pr !== task.pr) return state;
        const clusters = Math.max(state.clusters, 4);
        return {
          ...state,
          clusters,
          unclusteredFindings: 0,
          judges: state.judges.map((entry) => ({ ...entry, total: clusters })),
        };
      });
      return '4 distinct problems';
    }
    if (task.stage === Stage.Judge && task.pr && task.agent) {
      this.pipelineStates = this.pipelineStates.map((state) => {
        if (state.pr !== task.pr) return state;
        const judges = state.judges.map((entry) =>
          entry.judge === task.agent
            ? { ...entry, voted: entry.total, batches: Math.max(1, entry.batches), durationMs: 120_000, costUsd: 0.48 }
            : entry
        );
        return {
          ...state,
          judges,
          isScored: state.clusters > 0 && judges.every((entry) => entry.voted >= entry.total),
        };
      });
      return '4 problems judged';
    }
    if (task.stage !== Stage.Review || !task.pr || !task.agent || !task.trial) return 'done';
    const issues = 3 + ((task.agent.length + task.trial) % 5);
    this.runs = [
      ...this.runs,
      {
        pr: task.pr,
        contestant: task.agent,
        trial: task.trial,
        issues,
        confirmed: undefined,
        isScored: true,
        integrity: undefined,
        flags: [],
        exitCode: 0,
        startedAt: task.startedAt ?? new Date().toISOString(),
        durationMs: Date.now() - Date.parse(task.startedAt ?? new Date().toISOString()),
        outputTokens: 8400,
        costUsd: 0.62,
      },
    ];
    this.pipelineStates = this.pipelineStates.map((state) =>
      state.pr === task.pr
        ? { ...state, unclusteredFindings: state.unclusteredFindings + issues, isScored: false }
        : state
    );
    return `${issues} issues`;
  }
}
