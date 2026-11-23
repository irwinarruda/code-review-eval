import type { ContestantDTO } from '~/contracts/http/bench/bench';
import type { ScoreDTO, SiteResponseDTO } from '~/contracts/http/results/site';
import { Harness } from '~/domain/reviews/agent';
import type { ValueOf } from '~/domain/shared/value-of';

export type ContestantInfo = {
  harness: string;
  model: string;
  effort: string;
};

export type ContestantIndex = Record<string, ContestantInfo>;

export type ModelName = {
  name: string;
  vendor?: string;
};

const HarnessLabels: Record<string, string> = {
  [Harness.Claude]: 'Claude Code',
  [Harness.Codex]: 'Codex',
  [Harness.OpenCode]: 'opencode',
  [Harness.Antigravity]: 'Antigravity',
};

export const Brand = {
  Claude: 'claude',
  Gemini: 'gemini',
  OpenAI: 'openai',
  OpenCode: 'opencode',
} as const;
export type Brand = ValueOf<typeof Brand>;

const ModelBrands: [prefix: string, brand: Brand][] = [
  ['claude', Brand.Claude],
  ['gemini', Brand.Gemini],
  ['gpt', Brand.OpenAI],
];

const HarnessBrands: Record<string, Brand> = {
  [Harness.Claude]: Brand.Claude,
  [Harness.Codex]: Brand.OpenAI,
  [Harness.Antigravity]: Brand.Gemini,
};

export function harnessLabel(harness: string) {
  return HarnessLabels[harness] ?? harness;
}

export function modelName(model: string): ModelName {
  const cut = model.lastIndexOf('/');
  if (cut === -1) return { name: model };
  return { name: model.slice(cut + 1), vendor: model.slice(0, cut) };
}

export function brandOf(harness: string, model?: string): Brand | undefined {
  if (harness === Harness.OpenCode) return Brand.OpenCode;
  const { name } = modelName(model ?? '');
  const byModel = ModelBrands.find(([prefix]) => name.startsWith(prefix));
  return byModel ? byModel[1] : HarnessBrands[harness];
}

export function indexScores(scores: ScoreDTO[]): ContestantIndex {
  return Object.fromEntries(
    scores.map((score) => [score.contestant, { harness: score.harness, model: score.model, effort: score.effort }])
  );
}

export function indexContestants(contestants: ContestantDTO[]): ContestantIndex {
  return Object.fromEntries(
    contestants.map((contestant) => [
      contestant.slug,
      { harness: contestant.harness, model: contestant.model, effort: contestant.effort },
    ])
  );
}

export function indexSite(site: SiteResponseDTO): ContestantIndex {
  return { ...indexContestants(site.agents), ...indexScores(site.scores) };
}

export function contestantName(slug: string, index: ContestantIndex) {
  const info = index[slug];
  if (!info) return slug;
  const { name } = modelName(info.model);
  return info.effort ? `${name} · ${info.effort}` : name;
}
