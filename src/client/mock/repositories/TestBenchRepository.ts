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
  RunDetailResponseDTO,
  StartJobRequestDTO,
  TaskDTO,
} from '~/contracts/http/bench/bench';
import { Stage, TaskStatus } from '~/domain/bench/job';
import { Integrity } from '~/domain/reviews/run';

const AddPullRequestDelayMs = 1500;
const MissingPullRequestNumber = 404;

export class TestBenchRepository implements BenchRepository {
  private pullRequests: PullRequestDTO[] = [...demoPullRequests];
  private runs: BenchRunDTO[] = [...demoRuns];
  private jobs: JobDTO[] = buildDemoJobs();
  private hasServedState = false;

  async getState(): Promise<BenchStateResponseDTO> {
    if (this.hasServedState) this.jobs = this.jobs.map((job) => this.advance(job));
    this.hasServedState = true;
    return structuredClone({
      pullRequests: this.pullRequests,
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
    const tasks = buildJobTasks(dto.pullRequests, dto.contestants, dto.trials, this.runs);
    const job: JobDTO = {
      id: `job-${crypto.randomUUID().slice(0, 8)}`,
      startedAt: new Date().toISOString(),
      isRunning: true,
      pullRequests: dto.pullRequests,
      contestants: dto.contestants,
      trials: dto.trials,
      tasks,
    };
    this.jobs = [job, ...this.jobs];
    return structuredClone(job);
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
    if (task.stage === Stage.Inspect) return Integrity.Clean;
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
        startedAt: task.startedAt ?? new Date().toISOString(),
        durationMs: Date.now() - Date.parse(task.startedAt ?? new Date().toISOString()),
        outputTokens: 8400,
        costUsd: 0.62,
      },
    ];
    return `${issues} issues`;
  }
}
