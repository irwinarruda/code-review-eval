import { z } from 'zod';
import type { ValueOf } from '~/domain/shared/value-of';

export const SandboxMode = {
  Docker: 'docker',
  Host: 'host',
} as const;
export type SandboxMode = ValueOf<typeof SandboxMode>;

export const CostBasis = {
  Reported: 'reported',
  Estimated: 'estimated',
} as const;
export type CostBasis = ValueOf<typeof CostBasis>;

export const ModelUsageSchema = z.object({
  model: z.string(),
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  thinkingTokens: z.number().optional(),
  cacheReadTokens: z.number().optional(),
  cacheWriteTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
  webSearchRequests: z.number().optional(),
  contextWindow: z.number().optional(),
});
export type ModelUsage = z.infer<typeof ModelUsageSchema>;

export const UsageSchema = z.object({
  inputTokens: z.number().optional(),
  outputTokens: z.number().optional(),
  thinkingTokens: z.number().optional(),
  cacheReadTokens: z.number().optional(),
  cacheWriteTokens: z.number().optional(),
  totalTokens: z.number().optional(),
  costUsd: z.number().optional(),
  estimatedCostUsd: z.number().optional(),
  costBasis: z.enum([CostBasis.Reported, CostBasis.Estimated]).optional(),
  durationApiMs: z.number().optional(),
  ttftMs: z.number().optional(),
  numTurns: z.number().optional(),
  denials: z.number().optional(),
  stopReason: z.string().optional(),
  sessionId: z.string().optional(),
  models: z.array(ModelUsageSchema).optional(),
});
export type Usage = z.infer<typeof UsageSchema>;

export function effectiveCostUsd(usage: Usage) {
  return usage.costUsd ?? usage.estimatedCostUsd;
}

export function effectiveTotalTokens(usage: Usage) {
  if (usage.totalTokens !== undefined) {
    return usage.totalTokens;
  }
  const parts = [usage.inputTokens, usage.outputTokens, usage.cacheReadTokens, usage.cacheWriteTokens].filter(
    (value): value is number => value !== undefined
  );
  return parts.length === 0 ? undefined : parts.reduce((sum, value) => sum + value, 0);
}

function sumDefined(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length === 0 ? undefined : known.reduce((sum, value) => sum + value, 0);
}

export function sumUsage(usages: Usage[]): Usage {
  return {
    inputTokens: sumDefined(usages.map((usage) => usage.inputTokens)),
    outputTokens: sumDefined(usages.map((usage) => usage.outputTokens)),
    thinkingTokens: sumDefined(usages.map((usage) => usage.thinkingTokens)),
    cacheReadTokens: sumDefined(usages.map((usage) => usage.cacheReadTokens)),
    cacheWriteTokens: sumDefined(usages.map((usage) => usage.cacheWriteTokens)),
    totalTokens: sumDefined(usages.map(effectiveTotalTokens)),
    costUsd: sumDefined(usages.map(effectiveCostUsd)),
    durationApiMs: sumDefined(usages.map((usage) => usage.durationApiMs)),
    numTurns: sumDefined(usages.map((usage) => usage.numTurns)),
    denials: sumDefined(usages.map((usage) => usage.denials)),
  };
}
