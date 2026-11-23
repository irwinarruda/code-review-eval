import { z } from 'zod';
import { AgentDTO, ChangeRunDTO } from '~/contracts/http/results/site';
import { JobMode } from '~/domain/bench/job';

export const JobModeDTO = z.enum([JobMode.Full, JobMode.Review, JobMode.Judge]);
export type JobModeDTO = z.infer<typeof JobModeDTO>;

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

export const PullRequestJudgeStatusDTO = z.object({
  judge: z.string(),
  voted: z.number(),
  total: z.number(),
  batches: z.number(),
  durationMs: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
});
export type PullRequestJudgeStatusDTO = z.infer<typeof PullRequestJudgeStatusDTO>;

export const PullRequestPipelineDTO = z.object({
  pr: z.string(),
  clusters: z.number(),
  unclusteredFindings: z.number(),
  isScored: z.boolean(),
  judges: z.array(PullRequestJudgeStatusDTO),
});
export type PullRequestPipelineDTO = z.infer<typeof PullRequestPipelineDTO>;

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
  mode: JobModeDTO.optional(),
  judges: z.array(z.string()).optional(),
  tasks: z.array(TaskDTO),
});
export type JobDTO = z.infer<typeof JobDTO>;

export const BenchStateResponseDTO = z.object({
  benchmarkVersion: z.string().optional(),
  pullRequests: z.array(PullRequestDTO),
  pullRequestStates: z.array(PullRequestPipelineDTO).optional(),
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

export const ReviewResetDTO = z.object({
  pr: z.string(),
  contestant: z.string(),
  trial: z.number().int().min(1),
});
export type ReviewResetDTO = z.infer<typeof ReviewResetDTO>;

export const JudgeResetDTO = z.object({
  pr: z.string(),
  judge: z.string().optional(),
});
export type JudgeResetDTO = z.infer<typeof JudgeResetDTO>;

export const StartJobRequestDTO = z
  .object({
    pullRequests: z.array(z.string()).min(1),
    contestants: z.array(z.string()).default([]),
    trials: z.number().int().min(1).max(10).default(1),
    mode: JobModeDTO.optional(),
    judges: z.array(z.string()).optional(),
    retryFailed: z.boolean().optional(),
    resetReviews: z.array(ReviewResetDTO).optional(),
    resetJudges: z.array(JudgeResetDTO).optional(),
  })
  .refine(
    (data) =>
      data.mode === JobMode.Judge ||
      data.contestants.length > 0 ||
      (data.resetReviews?.length ?? 0) > 0 ||
      (data.resetJudges?.length ?? 0) > 0,
    { message: 'Select at least one contestant for review runs' }
  );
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

export const StopJobResponseDTO = z.object({
  job: JobDTO.optional(),
});
export type StopJobResponseDTO = z.infer<typeof StopJobResponseDTO>;

export const DeleteRunResponseDTO = z.object({
  deleted: z.boolean(),
});
export type DeleteRunResponseDTO = z.infer<typeof DeleteRunResponseDTO>;

export const ApiErrorDTO = z.object({
  error: z.string(),
});
export type ApiErrorDTO = z.infer<typeof ApiErrorDTO>;
