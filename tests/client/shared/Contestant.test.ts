import { expect, test } from 'bun:test';
import { Brand, brandOf } from '~/client/shared/utils/Contestant';
import { Harness } from '~/domain/reviews/agent';

test('a contestant wears the logo of its model', () => {
  expect(brandOf(Harness.Claude, 'claude-opus-5-5')).toBe(Brand.Claude);
  expect(brandOf(Harness.Antigravity, 'gemini-4-neon')).toBe(Brand.Gemini);
  expect(brandOf(Harness.Codex, 'gpt-6-luna')).toBe(Brand.OpenAI);
  expect(brandOf(Harness.Antigravity, 'claude-opus-5-5')).toBe(Brand.Claude);
});

test('everything that runs through opencode wears the opencode logo', () => {
  expect(brandOf(Harness.OpenCode, 'zai-coding-plan/glm-5.3')).toBe(Brand.OpenCode);
  expect(brandOf(Harness.OpenCode, 'github-copilot/claude-opus-5.5')).toBe(Brand.OpenCode);
});

test('a provider without a model wears the logo of the models it runs, and an unknown one wears none', () => {
  expect(brandOf(Harness.Claude)).toBe(Brand.Claude);
  expect(brandOf(Harness.Codex)).toBe(Brand.OpenAI);
  expect(brandOf(Harness.Antigravity)).toBe(Brand.Gemini);
  expect(brandOf('somewhere', 'llama-9')).toBeUndefined();
});
