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
  failureReason: z.string().optional(),
  inspection: InspectionSchema.optional(),
  rareCases: z.number(),
  recommendations: z.number(),
  findings: z.array(FindingSchema),
});
export type Run = z.infer<typeof RunSchema>;

const RateLimitPattern =
  /rate[\s_-]*limit|usage[\s_-]*limit|quota[\s_-]*(exceeded|reached|limit)|too many requests|\b429\b|overloaded|5-?hour|capacity|hit your limit|out of (usage|credits|tokens)|exhausted/i;
const AuthFailurePattern =
  /unauthorized|authentication|not logged in|login.*expired|invalid.*api.?key|\b401\b|\b403\b/i;

function excerpt(text: string) {
  const line = text
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
    .at(-1);
  if (!line) {
    return undefined;
  }
  return line.length > 160 ? `${line.slice(0, 157)}...` : line;
}

export function isRateLimitText(text?: string) {
  return Boolean(text && RateLimitPattern.test(text));
}

export function detectFailureReason(exitCode: number, stderr?: string, transcriptText?: string) {
  const combined = [stderr, transcriptText].filter((part): part is string => Boolean(part)).join('\n');
  if (RateLimitPattern.test(combined)) {
    const matched = combined
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => RateLimitPattern.test(line));
    const detail = matched ? excerpt(matched) : undefined;
    return detail ? `Rate limit or quota reached: ${detail}` : 'Rate limit or quota reached';
  }
  if (AuthFailurePattern.test(combined)) {
    const matched = combined
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => AuthFailurePattern.test(line));
    const detail = matched ? excerpt(matched) : undefined;
    return detail ? `Authentication required: ${detail}` : 'Authentication required';
  }
  if (exitCode !== 0) {
    const detail = stderr ? excerpt(stderr) : undefined;
    return detail ? `Exited with code ${exitCode}: ${detail}` : `Exited with code ${exitCode}`;
  }
  return undefined;
}

export function isFailedReview(run: { exitCode?: number; formatError?: string; failureReason?: string }) {
  return (run.exitCode !== undefined && run.exitCode !== 0) || Boolean(run.formatError) || Boolean(run.failureReason);
}

export function isScored(run: Run) {
  if (isFailedReview(run)) {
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
