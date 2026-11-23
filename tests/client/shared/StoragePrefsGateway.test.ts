import { describe, expect, test } from 'bun:test';
import { PrefsBootScript } from '~/client/shared/app/gateways/StoragePrefsGateway';

function boot(saved: Record<string, string>, isSystemLight = false) {
  const dataset: Record<string, string> = { theme: 'dark', palette: 'barro' };
  const run = new Function('document', 'localStorage', 'matchMedia', PrefsBootScript);
  run({ documentElement: { dataset } }, { getItem: (key: string) => saved[key] ?? null }, () => ({
    matches: isSystemLight,
  }));
  return dataset;
}

describe('Prefs boot script', () => {
  test('applies the saved theme and palette before the first paint', () => {
    const saved = { 'code-review-eval-theme': 'light', 'code-review-eval-palette': 'lila' };
    expect(boot(saved)).toEqual({ theme: 'light', palette: 'lila' });
  });

  test('with nothing saved, follows the system theme and stays on Barro', () => {
    expect(boot({}, true)).toEqual({ theme: 'light', palette: 'barro' });
    expect(boot({})).toEqual({ theme: 'dark', palette: 'barro' });
  });

  test('ignores a saved palette it does not know', () => {
    expect(boot({ 'code-review-eval-palette': 'neon' })).toEqual({ theme: 'dark', palette: 'barro' });
  });
});
