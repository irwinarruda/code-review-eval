import { z } from 'zod';

const IntervalDTO = z.tuple([z.number(), z.number()]);

export const AgentDTO = z.object({
  slug: z.string(),
  harness: z.string(),
  model: z.string(),
  effort: z.string(),
});
export type AgentDTO = z.infer<typeof AgentDTO>;

export const ScoreDTO = z.object({
  contestant: z.string(),
  harness: z.string(),
  model: z.string(),
  effort: z.string(),
  changes: z.number(),
  runs: z.number(),
  issues: z.number(),
  confirmed: z.number(),
  later: z.number(),
  rejected: z.number(),
  unsure: z.number(),
  findable: z.number(),
  precision: z.number().optional(),
  recall: z.number().optional(),
  f1: z.number().optional(),
  precisionInterval: IntervalDTO.optional(),
  recallInterval: IntervalDTO.optional(),
  minutesPerRun: z.number().optional(),
  inputTokensPerRun: z.number().optional(),
  outputTokensPerRun: z.number().optional(),
  thinkingTokensPerRun: z.number().optional(),
  cacheReadTokensPerRun: z.number().optional(),
  totalTokensPerRun: z.number().optional(),
  costUsdPerRun: z.number().optional(),
  costBasis: z.string().optional(),
  totalCostUsd: z.number().optional(),
  totalDurationMs: z.number().optional(),
});
export type ScoreDTO = z.infer<typeof ScoreDTO>;

export const HistoryScoreDTO = z.object({
  contestant: z.string(),
  precision: z.number().optional(),
  recall: z.number().optional(),
  f1: z.number().optional(),
});
export type HistoryScoreDTO = z.infer<typeof HistoryScoreDTO>;

export const HistoryEntryDTO = z.object({
  at: z.string(),
  benchmarkVersion: z.string().optional(),
  changes: z.number(),
  runs: z.number(),
  council: z.array(z.string()),
  scores: z.array(HistoryScoreDTO),
});
export type HistoryEntryDTO = z.infer<typeof HistoryEntryDTO>;

export const ProblemVoteDTO = z.object({
  judge: z.string(),
  verdict: z.string(),
  evidence: z.string(),
});
export type ProblemVoteDTO = z.infer<typeof ProblemVoteDTO>;

export const ProblemDTO = z.object({
  id: z.string(),
  title: z.string(),
  severity: z.string(),
  where: z.string(),
  scenario: z.string(),
  why: z.string(),
  verdict: z.string().optional(),
  votes: z.array(ProblemVoteDTO),
  foundBy: z.array(z.string()),
});
export type ProblemDTO = z.infer<typeof ProblemDTO>;

export const ChangeRunDTO = z.object({
  contestant: z.string(),
  trial: z.number(),
  benchmarkVersion: z.string().optional(),
  sandbox: z.string().optional(),
  issues: z.number(),
  confirmed: z.number().optional(),
  findings: z.array(z.string()).optional(),
  isScored: z.boolean(),
  integrity: z.string().optional(),
  integrityEvidence: z.string().optional(),
  flags: z.array(z.string()),
  exitCode: z.number().optional(),
  formatError: z.string().optional(),
  failureReason: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
  durationMs: z.number(),
  durationApiMs: z.number().optional(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  thinkingTokens: z.number().optional(),
  cacheReadTokens: z.number().optional(),
  cacheWriteTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
  costBasis: z.string().optional(),
  numTurns: z.number().optional(),
  stepCount: z.number().optional(),
  toolCallCount: z.number().optional(),
  inspectionDurationMs: z.number().optional(),
  inspectionCostUsd: z.number().optional(),
});
export type ChangeRunDTO = z.infer<typeof ChangeRunDTO>;

export const JudgeRunSummaryDTO = z.object({
  id: z.string(),
  judge: z.string(),
  benchmarkVersion: z.string(),
  sandbox: z.string(),
  clusters: z.number(),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  thinkingTokens: z.number().optional(),
  cacheReadTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
  costBasis: z.string().optional(),
  numTurns: z.number().optional(),
});
export type JudgeRunSummaryDTO = z.infer<typeof JudgeRunSummaryDTO>;

export const SupportTelemetryDTO = z.object({
  durationMs: z.number(),
  costUsd: z.number().optional(),
});
export type SupportTelemetryDTO = z.infer<typeof SupportTelemetryDTO>;

export const ChangeDTO = z.object({
  id: z.string(),
  repo: z.string(),
  number: z.number(),
  title: z.string(),
  url: z.string(),
  additions: z.number(),
  deletions: z.number(),
  problems: z.array(ProblemDTO),
  runs: z.array(ChangeRunDTO),
  judgeRuns: z.array(JudgeRunSummaryDTO).optional(),
  support: SupportTelemetryDTO.optional(),
});
export type ChangeDTO = z.infer<typeof ChangeDTO>;

export const JudgeDTO = z.object({
  judge: z.string(),
  fixRate: z.number().optional(),
  byContestant: z.array(z.object({ contestant: z.string(), fixRate: z.number().optional() })),
  batches: z.number().optional(),
  durationMs: z.number().optional(),
  minutesPerBatch: z.number().optional(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  thinkingTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
});
export type JudgeDTO = z.infer<typeof JudgeDTO>;

export const SiteTelemetryDTO = z.object({
  reviewDurationMs: z.number(),
  reviewTokens: z.number().optional(),
  reviewCostUsd: z.number().optional(),
  judgeDurationMs: z.number(),
  judgeTokens: z.number().optional(),
  judgeCostUsd: z.number().optional(),
  totalDurationMs: z.number(),
  totalCostUsd: z.number().optional(),
});
export type SiteTelemetryDTO = z.infer<typeof SiteTelemetryDTO>;

export const SiteResponseDTO = z.object({
  benchmarkVersion: z.string().optional(),
  generatedAt: z.string(),
  council: z.array(z.string()),
  agents: z.array(AgentDTO),
  problems: z.number(),
  unanimous: z.number().optional(),
  scores: z.array(ScoreDTO),
  history: z.array(HistoryEntryDTO),
  changes: z.array(ChangeDTO),
  judges: z.array(JudgeDTO),
  telemetry: SiteTelemetryDTO.optional(),
});
export type SiteResponseDTO = z.infer<typeof SiteResponseDTO>;
