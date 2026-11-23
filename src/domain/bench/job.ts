import type { ValueOf } from '~/domain/shared/value-of';

export const TaskStatus = {
  Pending: 'pending',
  Running: 'running',
  Done: 'done',
  Failed: 'failed',
} as const;
export type TaskStatus = ValueOf<typeof TaskStatus>;

export const Stage = {
  Review: 'review',
  Inspect: 'inspect',
  Cluster: 'cluster',
  Judge: 'judge',
  Score: 'score',
} as const;
export type Stage = ValueOf<typeof Stage>;

export type Task = {
  key: string;
  stage: Stage;
  pr?: string;
  agent?: string;
  trial?: number;
  status: TaskStatus;
  detail?: string;
  startedAt?: string;
  finishedAt?: string;
};

export type JobRequest = {
  pullRequests: string[];
  contestants: string[];
  trials: number;
};

export type Job = JobRequest & {
  id: string;
  pid: number;
  startedAt: string;
  finishedAt?: string;
  error?: string;
  tasks: Task[];
};

export function taskKey(stage: Stage, pr?: string, agent?: string, trial?: number) {
  return [stage, pr, agent, trial].filter((part) => part !== undefined).join(':');
}
