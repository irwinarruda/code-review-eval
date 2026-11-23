import type { JobLauncher } from '~/server/modules/bench/gateways/job-launcher';
import { JobRepository } from '~/server/modules/bench/repositories/job.repository';
import { BenchService } from '~/server/modules/bench/services/bench.service';
import { DoctorService } from '~/server/modules/bench/services/doctor.service';
import type { PullRequestSource } from '~/server/modules/dataset/gateways/pull-request-source';
import { PullRequestRepository } from '~/server/modules/dataset/repositories/pull-request.repository';
import { DatasetService } from '~/server/modules/dataset/services/dataset.service';
import { ClusterRepository } from '~/server/modules/judging/repositories/cluster.repository';
import { JudgeRunRepository } from '~/server/modules/judging/repositories/judge-run.repository';
import { VoteRepository } from '~/server/modules/judging/repositories/vote.repository';
import { ClusterService } from '~/server/modules/judging/services/cluster.service';
import { JudgeService } from '~/server/modules/judging/services/judge.service';
import { ResultsRepository } from '~/server/modules/results/repositories/results.repository';
import { ResultsService } from '~/server/modules/results/services/results.service';
import { RunRepository } from '~/server/modules/reviews/repositories/run.repository';
import { SkillRepository } from '~/server/modules/reviews/repositories/skill.repository';
import { InspectionService } from '~/server/modules/reviews/services/inspection.service';
import { ReviewService } from '~/server/modules/reviews/services/review.service';
import type { Config } from '~/server/shared/config/config';
import { createPaths } from '~/server/shared/config/paths';
import type { AgentRunner } from '~/server/shared/gateways/agent-runner';
import type { WorkspaceGateway } from '~/server/shared/gateways/workspace';

export type Gateways = {
  runner: AgentRunner;
  workspaces: WorkspaceGateway;
  pullRequestSource: PullRequestSource;
  launcher: JobLauncher;
  now: () => Date;
};

export function createServer(config: Config, gateways: Gateways) {
  const paths = createPaths(config);
  const { benchmark } = config;
  const { runner, workspaces, now } = gateways;
  const runs = new RunRepository(paths);
  const skills = new SkillRepository(paths);
  const clusterRepository = new ClusterRepository(paths);
  const judgeRunRepository = new JudgeRunRepository(paths);
  const dataset = new DatasetService(new PullRequestRepository(paths), gateways.pullRequestSource);
  const reviews = new ReviewService(benchmark, runs, skills, workspaces, runner, now);
  const inspections = new InspectionService(benchmark, runs, workspaces, runner, now);
  const clusters = new ClusterService(benchmark, clusterRepository, reviews, workspaces, runner, now);
  const judges = new JudgeService(
    benchmark,
    clusterRepository,
    new VoteRepository(paths),
    judgeRunRepository,
    skills,
    workspaces,
    runner,
    now
  );
  const results = new ResultsService(benchmark, new ResultsRepository(paths), dataset, reviews, clusters, judges, now);
  const bench = new BenchService(
    benchmark,
    new JobRepository(paths),
    gateways.launcher,
    dataset,
    reviews,
    inspections,
    clusters,
    judges,
    results,
    now
  );
  const doctor = new DoctorService(
    benchmark,
    workspaces,
    runner,
    `${paths.root}/package.json`,
    `${paths.cache}/doctor-probe`
  );
  return { config, services: { dataset, reviews, inspections, clusters, judges, results, bench, doctor } };
}

export type Server = ReturnType<typeof createServer>;
