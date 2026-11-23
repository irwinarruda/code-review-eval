import { type Agent, Harness } from '~/domain/reviews/agent';
import { enrichUsageCost } from '~/domain/reviews/pricing';
import { CostBasis, type ModelUsage, type Usage } from '~/domain/reviews/usage';

function numberOf(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function sumNumbers(values: (number | undefined)[]) {
  const known = values.filter((value): value is number => value !== undefined);
  return known.length === 0 ? undefined : known.reduce((sum, value) => sum + value, 0);
}

function claudeUsage(lines: any[]): Usage {
  const result = lines.findLast((line) => line.type === 'result');
  if (!result) {
    return {};
  }
  const entries = Object.entries<any>(result.modelUsage ?? {});
  const models: ModelUsage[] = entries.map(([model, entry]) => {
    const inputTokens = numberOf(entry?.inputTokens);
    const outputTokens = numberOf(entry?.outputTokens);
    const thinkingTokens = numberOf(entry?.thinkingTokens);
    const cacheReadTokens = numberOf(entry?.cacheReadInputTokens);
    const cacheWriteTokens = numberOf(entry?.cacheCreationInputTokens);
    const totalTokens = sumNumbers([inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens]);
    return {
      model,
      inputTokens,
      outputTokens,
      thinkingTokens,
      cacheReadTokens,
      cacheWriteTokens,
      totalTokens,
      costUsd: numberOf(entry?.costUSD),
      webSearchRequests: numberOf(entry?.webSearchRequests),
      contextWindow: numberOf(entry?.contextWindow),
    };
  });
  const inputTokens = sumNumbers(models.map((item) => item.inputTokens)) ?? numberOf(result.usage?.input_tokens);
  const outputTokens = sumNumbers(models.map((item) => item.outputTokens)) ?? numberOf(result.usage?.output_tokens);
  const thinkingTokens =
    sumNumbers(models.map((item) => item.thinkingTokens)) ??
    numberOf(result.usage?.output_tokens_details?.thinking_tokens);
  const cacheReadTokens =
    sumNumbers(models.map((item) => item.cacheReadTokens)) ?? numberOf(result.usage?.cache_read_input_tokens);
  const cacheWriteTokens =
    sumNumbers(models.map((item) => item.cacheWriteTokens)) ?? numberOf(result.usage?.cache_creation_input_tokens);
  const costUsd = numberOf(result.total_cost_usd) ?? sumNumbers(models.map((item) => item.costUsd));
  return {
    inputTokens,
    outputTokens,
    thinkingTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens: sumNumbers([inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens]),
    costUsd,
    costBasis: costUsd !== undefined ? CostBasis.Reported : undefined,
    durationApiMs: numberOf(result.duration_api_ms),
    ttftMs: numberOf(result.ttft_ms),
    numTurns: numberOf(result.num_turns),
    denials: Array.isArray(result.permission_denials) ? result.permission_denials.length : undefined,
    stopReason: typeof result.stop_reason === 'string' ? result.stop_reason : undefined,
    sessionId: typeof result.session_id === 'string' ? result.session_id : undefined,
    models: models.length > 0 ? models : undefined,
  };
}

function codexUsage(lines: any[]): Usage {
  const turns = lines.filter((line) => line.type === 'turn.completed');
  if (turns.length === 0) {
    return {};
  }
  const rawInput = sumNumbers(turns.map((turn) => numberOf(turn.usage?.input_tokens)));
  const cacheReadTokens = sumNumbers(turns.map((turn) => numberOf(turn.usage?.cached_input_tokens)));
  const cacheWriteTokens = sumNumbers(turns.map((turn) => numberOf(turn.usage?.cache_write_input_tokens)));
  const outputTokens = sumNumbers(turns.map((turn) => numberOf(turn.usage?.output_tokens)));
  const thinkingTokens = sumNumbers(turns.map((turn) => numberOf(turn.usage?.reasoning_output_tokens)));
  const inputTokens = rawInput === undefined ? undefined : Math.max(0, rawInput - (cacheReadTokens ?? 0));
  return {
    inputTokens,
    outputTokens,
    thinkingTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens: sumNumbers([rawInput, outputTokens]),
    numTurns: turns.length,
  };
}

function antigravityUsage(lines: any[]): Usage {
  const result = lines.findLast((line) => line.event === 'result')?.result;
  const usage = result?.usage;
  if (!usage) {
    return {};
  }
  const inputTokens = numberOf(usage.input_tokens);
  const visibleOutput = numberOf(usage.output_tokens);
  const thinkingTokens = numberOf(usage.thinking_tokens);
  const cacheReadTokens = numberOf(usage.cache_read_tokens);
  const outputTokens =
    visibleOutput !== undefined || thinkingTokens !== undefined
      ? (visibleOutput ?? 0) + (thinkingTokens ?? 0)
      : undefined;
  return {
    inputTokens,
    outputTokens,
    thinkingTokens,
    cacheReadTokens,
    totalTokens: sumNumbers([inputTokens, outputTokens, cacheReadTokens]),
    durationApiMs:
      typeof result?.duration_seconds === 'number' ? Math.round(result.duration_seconds * 1000) : undefined,
    numTurns: numberOf(result?.num_turns),
    stopReason: typeof result?.status === 'string' ? result.status : undefined,
    sessionId: typeof result?.conversation_id === 'string' ? result.conversation_id : undefined,
  };
}

function openCodeUsage(lines: any[]): Usage {
  const events = lines.filter((line) => line.part?.tokens || line.tokens || line.part?.cost !== undefined);
  if (events.length === 0) {
    return {};
  }
  const tokensOf = (line: any) => line.part?.tokens ?? line.tokens;
  const inputTokens = sumNumbers(events.map((line) => numberOf(tokensOf(line)?.input)));
  const visibleOutput = sumNumbers(events.map((line) => numberOf(tokensOf(line)?.output)));
  const thinkingTokens = sumNumbers(events.map((line) => numberOf(tokensOf(line)?.reasoning)));
  const cacheReadTokens = sumNumbers(events.map((line) => numberOf(tokensOf(line)?.cache?.read)));
  const cacheWriteTokens = sumNumbers(events.map((line) => numberOf(tokensOf(line)?.cache?.write)));
  const outputTokens =
    visibleOutput !== undefined || thinkingTokens !== undefined
      ? (visibleOutput ?? 0) + (thinkingTokens ?? 0)
      : undefined;
  const costUsd = sumNumbers(events.map((line) => numberOf(line.part?.cost ?? line.cost)));
  return {
    inputTokens,
    outputTokens,
    thinkingTokens,
    cacheReadTokens,
    cacheWriteTokens,
    totalTokens: sumNumbers([inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens]),
    costUsd,
    costBasis: costUsd !== undefined ? CostBasis.Reported : undefined,
    numTurns: events.length,
  };
}

export function parseUsage(agent: Agent, lines: any[]): Usage {
  const raw =
    agent.harness === Harness.Claude
      ? claudeUsage(lines)
      : agent.harness === Harness.Codex
        ? codexUsage(lines)
        : agent.harness === Harness.Antigravity
          ? antigravityUsage(lines)
          : openCodeUsage(lines);
  return enrichUsageCost(agent.model, raw);
}
