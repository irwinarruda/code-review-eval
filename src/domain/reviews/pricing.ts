import { CostBasis, type Usage } from '~/domain/reviews/usage';

type ModelRates = {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
};

const PricingTable: [prefix: string, rates: ModelRates][] = [
  ['claude-opus-5-5', { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75 }],
  ['claude-fable-5-2', { input: 15, output: 75, cacheRead: 1.5, cacheWrite: 18.75 }],
  ['claude-sonnet-5-5', { input: 3, output: 15, cacheRead: 0.3, cacheWrite: 3.75 }],
  ['claude-haiku-5-5', { input: 1, output: 5, cacheRead: 0.1, cacheWrite: 1.25 }],
  ['gemini-4-neon', { input: 2.5, output: 15, cacheRead: 0.25, cacheWrite: 2.5 }],
  ['gemini-4-argon', { input: 1.25, output: 10, cacheRead: 0.125, cacheWrite: 1.25 }],
  ['gemini-4-hydrogen', { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 }],
  ['gpt-6.2-astra', { input: 8, output: 40, cacheRead: 0.4, cacheWrite: 10 }],
  ['gpt-6.2-sol', { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 }],
  ['gpt-6.1-terra', { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1.25 }],
  ['gpt-6-luna', { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 }],
  ['zai-coding-plan/glm-5.3-flash', { input: 0.15, output: 0.6, cacheRead: 0.03, cacheWrite: 0.15 }],
  ['glm-5.3-flash', { input: 0.15, output: 0.6, cacheRead: 0.03, cacheWrite: 0.15 }],
  ['zai-coding-plan/glm-5.3', { input: 0.6, output: 2.2, cacheRead: 0.1, cacheWrite: 0.6 }],
  ['glm-5.3', { input: 0.6, output: 2.2, cacheRead: 0.1, cacheWrite: 0.6 }],
];

function ratesFor(model: string) {
  const normalized = model.toLowerCase();
  return PricingTable.find(([prefix]) => normalized.includes(prefix))?.[1];
}

export function estimateCostUsd(model: string, usage: Usage) {
  const rates = ratesFor(model);
  if (!rates) {
    return undefined;
  }
  const hasAny =
    usage.inputTokens !== undefined ||
    usage.outputTokens !== undefined ||
    usage.cacheReadTokens !== undefined ||
    usage.cacheWriteTokens !== undefined;
  if (!hasAny) {
    return undefined;
  }
  const total =
    ((usage.inputTokens ?? 0) * rates.input +
      (usage.outputTokens ?? 0) * rates.output +
      (usage.cacheReadTokens ?? 0) * rates.cacheRead +
      (usage.cacheWriteTokens ?? 0) * rates.cacheWrite) /
    1_000_000;
  return Number(total.toFixed(6));
}

export function enrichUsageCost(model: string, usage: Usage): Usage {
  if (usage.costUsd !== undefined) {
    return { ...usage, costBasis: usage.costBasis ?? CostBasis.Reported };
  }
  const estimated = estimateCostUsd(model, usage);
  if (estimated === undefined) {
    return usage;
  }
  return { ...usage, costUsd: estimated, estimatedCostUsd: estimated, costBasis: CostBasis.Estimated };
}
