import { z } from 'zod';
import { ClusterRunSchema } from '~/domain/judging/cluster';
import { JudgeRunSchema } from '~/domain/judging/judge-run';
import { RunSchema } from '~/domain/reviews/run';
import { UsageSchema } from '~/domain/reviews/usage';

export const StageSummaryDTO = z.object({
  runs: z.number(),
  durationMs: z.number(),
  usage: UsageSchema,
});
export type StageSummaryDTO = z.infer<typeof StageSummaryDTO>;

export const TelemetryLedgerDTO = z.object({
  schemaVersion: z.number(),
  benchmarkVersion: z.string(),
  generatedAt: z.string(),
  council: z.array(z.string()),
  totals: z.object({
    reviews: StageSummaryDTO,
    inspections: StageSummaryDTO,
    clustering: StageSummaryDTO,
    judging: StageSummaryDTO,
    durationMs: z.number(),
    totalTokens: z.number().optional(),
    costUsd: z.number().optional(),
  }),
  reviews: z.array(RunSchema),
  clusters: z.array(ClusterRunSchema),
  judges: z.array(JudgeRunSchema),
});
export type TelemetryLedgerDTO = z.infer<typeof TelemetryLedgerDTO>;
