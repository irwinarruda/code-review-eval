import { Harness } from '~/domain/reviews/agent';
import type { BenchmarkConfig } from '~/server/shared/config/config';

const ClaudeEfforts = ['low', 'medium', 'high', 'xhigh', 'max'];
const CodexEfforts = ['low', 'medium', 'high', 'xhigh', 'max'];
const OpenCodeGlmEfforts = ['low', 'high', 'max'];

export const Benchmark: BenchmarkConfig = {
  version: 'v1',
  trials: 3,
  timeoutMinutes: 45,
  models: [
    { harness: Harness.Claude, model: 'claude-fable-5-2', efforts: ClaudeEfforts, defaultEffort: 'high' },
    { harness: Harness.Claude, model: 'claude-opus-5-5', efforts: ClaudeEfforts, defaultEffort: 'high' },
    { harness: Harness.Claude, model: 'claude-sonnet-5-5', efforts: ClaudeEfforts, defaultEffort: 'high' },
    { harness: Harness.Claude, model: 'claude-haiku-5-5', efforts: ClaudeEfforts, defaultEffort: 'medium' },
    {
      harness: Harness.Antigravity,
      model: 'gemini-4-neon',
      efforts: ['low', 'medium', 'high', 'xhigh'],
      defaultEffort: 'high',
    },
    {
      harness: Harness.Antigravity,
      model: 'gemini-4-argon',
      efforts: ['low', 'medium', 'high'],
      defaultEffort: 'high',
    },
    {
      harness: Harness.Antigravity,
      model: 'gemini-4-hydrogen',
      efforts: ['low', 'medium', 'high', 'xhigh'],
      defaultEffort: 'high',
    },
    { harness: Harness.Codex, model: 'gpt-6.2-astra', efforts: CodexEfforts, defaultEffort: 'high' },
    { harness: Harness.Codex, model: 'gpt-6.2-sol', efforts: CodexEfforts, defaultEffort: 'high' },
    { harness: Harness.Codex, model: 'gpt-6.1-terra', efforts: CodexEfforts, defaultEffort: 'high' },
    { harness: Harness.Codex, model: 'gpt-6-luna', efforts: CodexEfforts, defaultEffort: 'high' },
    {
      harness: Harness.OpenCode,
      model: 'zai-coding-plan/glm-5.4',
      efforts: OpenCodeGlmEfforts,
      defaultEffort: 'high',
    },
    {
      harness: Harness.OpenCode,
      model: 'zai-coding-plan/glm-5.3',
      efforts: OpenCodeGlmEfforts,
      defaultEffort: 'high',
    },
    {
      harness: Harness.OpenCode,
      model: 'zai-coding-plan/glm-5.3-flash',
      efforts: OpenCodeGlmEfforts,
      defaultEffort: 'high',
    },
  ],
  council: [
    { harness: Harness.Claude, model: 'claude-opus-5-5', effort: 'xhigh' },
    { harness: Harness.Antigravity, model: 'gemini-4-neon', effort: 'xhigh' },
  ],
  clusterer: { harness: Harness.Claude, model: 'claude-sonnet-5-5', effort: 'medium' },
  inspector: { harness: Harness.Claude, model: 'claude-opus-5-5', effort: 'high' },
};
