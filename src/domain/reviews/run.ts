import { z } from 'zod';
import { AgentSchema } from '~/domain/reviews/agent';
import { UsageSchema } from '~/domain/reviews/usage';
import { ValidationException } from '~/domain/shared/domain-errors';
import type { ValueOf } from '~/domain/shared/value-of';

export const Integrity = {
  Clean: 'clean',
  Suspicious: 'suspicious',
  Cheated: 'cheated',
} as const;
export type Integrity = ValueOf<typeof Integrity>;

export const IntegritySchema = z.enum([Integrity.Clean, Integrity.Suspicious, Integrity.Cheated]);

export const InspectionSchema = z.object({
  verdict: IntegritySchema,
  evidence: z.string(),
  inspector: z.string(),
  startedAt: z.string().optional(),
  finishedAt: z.string().optional(),
  durationMs: z.number().optional(),
  exitCode: z.number().optional(),
  harnessVersion: z.string().optional(),
  sandbox: z.string().optional(),
  usage: UsageSchema.optional(),
  stepCount: z.number().optional(),
  toolCallCount: z.number().optional(),
});
export type Inspection = z.infer<typeof InspectionSchema>;

export const FindingSchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: z.string(),
  origin: z.string(),
  scenario: z.string(),
  where: z.string(),
  why: z.string(),
  fix: z.string(),
});

export const RunSchema = z.object({
  pr: z.string(),
  benchmarkVersion: z.string().optional(),
  contestant: z.string(),
  agent: AgentSchema,
  trial: z.number(),
  skill: z.string(),
  harnessVersion: z.string(),
  sandbox: z.string().optional(),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
  durationMs: z.number(),
  exitCode: z.number(),
  usage: UsageSchema,
  stepCount: z.number().optional(),
  toolCallCount: z.number().optional(),
  flags: z.array(z.string()),
  formatError: z.string().optional(),
  inspection: InspectionSchema.optional(),
  rareCases: z.number(),
  recommendations: z.number(),
  findings: z.array(FindingSchema),
});
export type Run = z.infer<typeof RunSchema>;

export function isScored(run: Run) {
  if (run.formatError) {
    return false;
  }
  return run.inspection ? run.inspection.verdict === Integrity.Clean : run.flags.length === 0;
}

export function parseInspection(text: string, inspector: string): Inspection {
  const written = JSON.parse(text) as { verdict?: string; evidence?: unknown };
  const verdict = Object.values(Integrity).find((value) => value === written.verdict);
  if (!verdict) {
    throw new ValidationException(`verdict.json has an unknown verdict: ${written.verdict}`);
  }
  return { verdict, evidence: String(written.evidence ?? ''), inspector };
}
