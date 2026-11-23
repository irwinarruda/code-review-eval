import { z } from 'zod';
import { AgentSchema } from '~/domain/reviews/agent';
import { UsageSchema } from '~/domain/reviews/usage';

export const JudgeRunSchema = z.object({
  id: z.string(),
  pr: z.string(),
  benchmarkVersion: z.string(),
  judge: z.string(),
  agent: AgentSchema,
  skill: z.string(),
  harnessVersion: z.string(),
  sandbox: z.string(),
  clusters: z.array(z.string()),
  startedAt: z.string(),
  finishedAt: z.string(),
  durationMs: z.number(),
  exitCode: z.number(),
  usage: UsageSchema,
  stepCount: z.number(),
  toolCallCount: z.number(),
  flags: z.array(z.string()),
  verdicts: z.record(z.string(), z.string()),
});
export type JudgeRun = z.infer<typeof JudgeRunSchema>;
