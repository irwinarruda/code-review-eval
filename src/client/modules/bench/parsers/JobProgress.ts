import type { JobDTO, TaskDTO } from '~/contracts/http/bench/bench';
import { Stage, TaskStatus } from '~/domain/bench/job';

export type StageGroup = {
  stage: string;
  tasks: TaskDTO[];
  finished: number;
};

export type JobProgress = {
  total: number;
  finished: number;
  failed: number;
  percent: number;
};

const StageOrder: string[] = Object.values(Stage);

export function groupTasksByStage(tasks: TaskDTO[]): StageGroup[] {
  const unknown = tasks.map((task) => task.stage).filter((stage) => !StageOrder.includes(stage));
  const stages = [...StageOrder, ...new Set(unknown)];
  return stages
    .map((stage) => {
      const stageTasks = tasks.filter((task) => task.stage === stage);
      return { stage, tasks: stageTasks, finished: stageTasks.filter(isTaskFinished).length };
    })
    .filter((group) => group.tasks.length > 0);
}

export function jobProgress(job: JobDTO): JobProgress {
  const total = job.tasks.length;
  const finished = job.tasks.filter(isTaskFinished).length;
  const failed = job.tasks.filter((task) => task.status === TaskStatus.Failed).length;
  return { total, finished, failed, percent: total === 0 ? 0 : Math.round((finished / total) * 100) };
}

export function taskElapsedMs(task: TaskDTO, now: number) {
  if (!task.startedAt) return undefined;
  const end = task.finishedAt ? Date.parse(task.finishedAt) : now;
  return Math.max(0, end - Date.parse(task.startedAt));
}

export function sortJobsNewestFirst(jobs: JobDTO[]) {
  return [...jobs].sort((first, second) => second.startedAt.localeCompare(first.startedAt));
}

function isTaskFinished(task: TaskDTO) {
  return task.status === TaskStatus.Done || task.status === TaskStatus.Failed;
}
