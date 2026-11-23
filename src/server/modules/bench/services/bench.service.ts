import { type Job, type JobRequest, Stage, type Task, TaskStatus, taskKey } from '~/domain/bench/job';
import type { PullRequest } from '~/domain/dataset/pull-request';
import { type Agent, agentSlug, contestantsOf } from '~/domain/reviews/agent';
import type { JobLauncher } from '~/server/modules/bench/gateways/job-launcher';
import type { JobRepository } from '~/server/modules/bench/repositories/job.repository';
import { runQueues } from '~/server/modules/bench/utils/queues';
import type { DatasetService } from '~/server/modules/dataset/services/dataset.service';
import type { ClusterService } from '~/server/modules/judging/services/cluster.service';
import type { JudgeService } from '~/server/modules/judging/services/judge.service';
import type { ResultsService } from '~/server/modules/results/services/results.service';
import type { InspectionService } from '~/server/modules/reviews/services/inspection.service';
import type { ReviewService } from '~/server/modules/reviews/services/review.service';
import type { BenchmarkConfig } from '~/server/shared/config/config';
import { ConflictException, NotFoundException } from '~/server/shared/errors/application-errors';

type ReviewUnit = {
  pr: PullRequest;
  agent: Agent;
  trial: number;
};

type TaskListener = (task: Task) => void;

export class BenchService {
  constructor(
    private readonly benchmark: BenchmarkConfig,
    private readonly jobs: JobRepository,
    private readonly launcher: JobLauncher,
    private readonly dataset: DatasetService,
    private readonly reviews: ReviewService,
    private readonly inspections: InspectionService,
    private readonly clusters: ClusterService,
    private readonly judges: JudgeService,
    private readonly results: ResultsService,
    private readonly now: () => Date
  ) {}

  state() {
    return {
      benchmark: this.benchmark,
      changes: this.dataset.list().map((pr) => this.results.change(pr)),
      jobs: this.jobs.list().map((job) => ({ job, isRunning: this.isRunning(job) })),
    };
  }

  runDetail(pr: string, contestant: string, trial: number) {
    const [pullRequest] = this.dataset.get([pr]);
    if (!pullRequest) {
      throw new NotFoundException(`No pull request "${pr}" in the dataset`);
    }
    const detail = this.reviews.detail(this.reviews.get(pr, contestant, trial));
    return { ...detail, change: this.results.change(pullRequest), council: this.benchmark.council.map(agentSlug) };
  }

  start(request: JobRequest) {
    const job = this.create(request, 0);
    const launched: Job = { ...job, pid: this.launcher.launch(job.id) };
    this.jobs.save(launched);
    return launched;
  }

  create(request: JobRequest, pid: number) {
    const prs = this.dataset.get(request.pullRequests);
    const agents = this.contestants(request.contestants);
    if (this.jobs.list().some((job) => this.isRunning(job))) {
      throw new ConflictException('A run is already in progress');
    }
    const startedAt = this.now().toISOString();
    const job: Job = {
      ...request,
      id: `job-${startedAt.replace(/\D/g, '').slice(0, 17)}`,
      pid,
      startedAt,
      tasks: this.plan(this.units(prs, agents, request.trials), prs),
    };
    this.jobs.save(job);
    return job;
  }

  async execute(id: string, pid: number, listener?: TaskListener) {
    const stored = this.jobs.find(id);
    if (!stored) {
      throw new NotFoundException(`No job "${id}"`);
    }
    const job: Job = { ...stored, pid };
    try {
      this.jobs.save(job);
      const prs = this.dataset.get(job.pullRequests);
      const units = this.units(prs, this.contestants(job.contestants), job.trials);
      await runQueues(
        units,
        (unit) => unit.agent.harness,
        (unit) => this.reviewAndInspect(job, unit, listener)
      );
      for (const pr of prs) {
        await this.step(job, taskKey(Stage.Cluster, pr.id), listener, async () => {
          const result = await this.clusters.cluster(pr);
          return `${result.total} distinct problems, ${result.added} new`;
        });
      }
      const seats = prs.flatMap((pr) => this.benchmark.council.map((judge) => ({ pr, judge })));
      await runQueues(
        seats,
        (seat) => seat.judge.harness,
        async (seat) => {
          await this.step(job, taskKey(Stage.Judge, seat.pr.id, agentSlug(seat.judge)), listener, async () => {
            const judged = await this.judges.judge(seat.pr, seat.judge);
            return `${judged} problems judged`;
          });
        }
      );
      await this.step(job, taskKey(Stage.Score), listener, async () => {
        const site = this.results.publish();
        return `${site.scores.length} contestants scored`;
      });
    } catch (error) {
      job.error = error instanceof Error ? error.message : String(error);
    } finally {
      for (const task of job.tasks) {
        if (task.status === TaskStatus.Pending) {
          task.status = TaskStatus.Failed;
          task.detail = 'not run';
        }
      }
      job.finishedAt = this.now().toISOString();
      this.jobs.save(job);
    }
    return job;
  }

  private async reviewAndInspect(job: Job, unit: ReviewUnit, listener?: TaskListener) {
    const contestant = agentSlug(unit.agent);
    let run = this.reviews.find(unit.pr.id, contestant, unit.trial);
    if (!run) {
      await this.step(job, taskKey(Stage.Review, unit.pr.id, contestant, unit.trial), listener, async () => {
        run = await this.reviews.review(unit.pr, unit.agent, unit.trial);
        return run.formatError ?? `${run.findings.length} issues`;
      });
    }
    if (run && !run.inspection) {
      const reviewed = run;
      await this.step(job, taskKey(Stage.Inspect, unit.pr.id, contestant, unit.trial), listener, async () => {
        const inspected = await this.inspections.inspect(reviewed);
        return inspected.inspection?.verdict ?? '';
      });
    }
  }

  private async step(job: Job, key: string, listener: TaskListener | undefined, work: () => Promise<string>) {
    const task = job.tasks.find((candidate) => candidate.key === key);
    if (!task) {
      return;
    }
    try {
      task.status = TaskStatus.Running;
      task.startedAt = this.now().toISOString();
      this.jobs.save(job);
      listener?.(task);
      task.detail = await work();
      task.status = TaskStatus.Done;
    } catch (error) {
      task.status = TaskStatus.Failed;
      task.detail = error instanceof Error ? error.message : String(error);
    } finally {
      task.finishedAt = this.now().toISOString();
      this.jobs.save(job);
      listener?.(task);
    }
  }

  private plan(units: ReviewUnit[], prs: PullRequest[]) {
    const tasks: Task[] = [];
    for (const unit of units) {
      const contestant = agentSlug(unit.agent);
      const run = this.reviews.find(unit.pr.id, contestant, unit.trial);
      const ids = { pr: unit.pr.id, agent: contestant, trial: unit.trial, status: TaskStatus.Pending };
      if (!run) {
        tasks.push({ key: taskKey(Stage.Review, unit.pr.id, contestant, unit.trial), stage: Stage.Review, ...ids });
      }
      if (!run?.inspection) {
        tasks.push({ key: taskKey(Stage.Inspect, unit.pr.id, contestant, unit.trial), stage: Stage.Inspect, ...ids });
      }
    }
    for (const pr of prs) {
      tasks.push({ key: taskKey(Stage.Cluster, pr.id), stage: Stage.Cluster, pr: pr.id, status: TaskStatus.Pending });
    }
    for (const pr of prs) {
      for (const judge of this.benchmark.council.map(agentSlug)) {
        tasks.push({
          key: taskKey(Stage.Judge, pr.id, judge),
          stage: Stage.Judge,
          pr: pr.id,
          agent: judge,
          status: TaskStatus.Pending,
        });
      }
    }
    tasks.push({ key: taskKey(Stage.Score), stage: Stage.Score, status: TaskStatus.Pending });
    return tasks;
  }

  private units(prs: PullRequest[], agents: Agent[], trials: number) {
    return prs.flatMap((pr) =>
      agents.flatMap((agent) => Array.from({ length: trials }, (_, index) => ({ pr, agent, trial: index + 1 })))
    );
  }

  private contestants(slugs: string[]) {
    return slugs.map((slug) => {
      const agent = contestantsOf(this.benchmark.models).find((candidate) => agentSlug(candidate) === slug);
      if (!agent) {
        throw new NotFoundException(`No contestant "${slug}" in the benchmark configuration`);
      }
      return agent;
    });
  }

  private isRunning(job: Job) {
    return !job.finishedAt && this.launcher.isAlive(job.pid);
  }
}
