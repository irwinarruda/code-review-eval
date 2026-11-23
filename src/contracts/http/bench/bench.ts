import { z } from 'zod';
import { AgentDTO, ChangeRunDTO } from '~/contracts/http/results/site';

export const ContestantDTO = AgentDTO;
export type ContestantDTO = z.infer<typeof ContestantDTO>;

export const ModelDTO = z.object({
  harness: z.string(),
  model: z.string(),
  efforts: z.array(z.string()),
  defaultEffort: z.string(),
});
export type ModelDTO = z.infer<typeof ModelDTO>;

export const PullRequestDTO = z.object({
  id: z.string(),
  repo: z.string(),
  number: z.number(),
  title: z.string(),
  url: z.string(),
  additions: z.number(),
  deletions: z.number(),
  head: z.string(),
  pinSource: z.string().optional(),
});
export type PullRequestDTO = z.infer<typeof PullRequestDTO>;

export const BenchRunDTO = ChangeRunDTO.extend({ pr: z.string() });
export type BenchRunDTO = z.infer<typeof BenchRunDTO>;

export const TaskDTO = z.object({
  key: z.string(),
  stage: z.string(),
  pr: z.string().optional(),
  agent: z.string().optional(),
  trial: z.number().optional(),
  status: z.string(),
  detail: z.string().optional(),
  startedAt: z.string().optional(),
  finishedAt: z.string().optional(),
});
export type TaskDTO = z.infer<typeof TaskDTO>;

export const JobDTO = z.object({
  id: z.string(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
  error: z.string().optional(),
  isRunning: z.boolean(),
  pullRequests: z.array(z.string()),
  contestants: z.array(z.string()),
  trials: z.number(),
  tasks: z.array(TaskDTO),
});
export type JobDTO = z.infer<typeof JobDTO>;

export const BenchStateResponseDTO = z.object({
  benchmarkVersion: z.string().optional(),
  pullRequests: z.array(PullRequestDTO),
  models: z.array(ModelDTO),
  contestants: z.array(ContestantDTO),
  council: z.array(z.string()),
  inspector: z.string(),
  agents: z.array(ContestantDTO),
  trials: z.number(),
  runs: z.array(BenchRunDTO),
  jobs: z.array(JobDTO),
});
export type BenchStateResponseDTO = z.infer<typeof BenchStateResponseDTO>;

export const StartJobRequestDTO = z.object({
  pullRequests: z.array(z.string()).min(1),
  contestants: z.array(z.string()).min(1),
  trials: z.number().int().min(1).max(10),
});
export type StartJobRequestDTO = z.infer<typeof StartJobRequestDTO>;

export const AddPullRequestRequestDTO = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
  number: z.number().int().min(1),
});
export type AddPullRequestRequestDTO = z.infer<typeof AddPullRequestRequestDTO>;

export const StepDTO = z.object({
  kind: z.string(),
  text: z.string().optional(),
  tool: z.string().optional(),
  input: z.string().optional(),
  output: z.string().optional(),
});
export type StepDTO = z.infer<typeof StepDTO>;

export const RunDetailResponseDTO = z.object({
  run: BenchRunDTO,
  review: z.string().optional(),
  thread: z.array(StepDTO),
});
export type RunDetailResponseDTO = z.infer<typeof RunDetailResponseDTO>;

export const ApiErrorDTO = z.object({
  error: z.string(),
});
export type ApiErrorDTO = z.infer<typeof ApiErrorDTO>;
