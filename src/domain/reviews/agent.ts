import { z } from 'zod';
import type { ValueOf } from '~/domain/shared/value-of';

export const Harness = {
  Claude: 'claude',
  Codex: 'codex',
  OpenCode: 'opencode',
  Antigravity: 'agy',
} as const;
export type Harness = ValueOf<typeof Harness>;

export const HarnessSchema = z.enum([Harness.Claude, Harness.Codex, Harness.OpenCode, Harness.Antigravity]);

export const AgentSchema = z.object({
  harness: HarnessSchema,
  model: z.string(),
  effort: z.string(),
});
export type Agent = z.infer<typeof AgentSchema>;

export type ModelOption = {
  harness: Harness;
  model: string;
  efforts: string[];
  defaultEffort: string;
};

export function contestantsOf(models: ModelOption[]): Agent[] {
  return models.flatMap((option) =>
    option.efforts.map((effort) => ({ harness: option.harness, model: option.model, effort }))
  );
}

export function defaultContestants(models: ModelOption[]): Agent[] {
  return models.map((option) => ({ harness: option.harness, model: option.model, effort: option.defaultEffort }));
}

export function agentSlug(agent: Agent) {
  return `${agent.harness}-${agent.model}-${agent.effort}`.replace(/[^a-zA-Z0-9.]+/g, '-').replace(/-$/, '');
}
