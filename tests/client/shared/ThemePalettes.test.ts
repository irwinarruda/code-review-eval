import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dir, '../../../src/client/shared/styles/tailwind.css'), 'utf8');

const Statuses = ['success', 'warning', 'danger', 'info'];

function blocks() {
  return [...css.matchAll(/^ {2}(\S[^{\n]*) \{\n([\s\S]*?)\n {2}\}/gm)].map(([, selector = '', body = '']) => ({
    selector,
    body,
  }));
}

function paletteBlocks() {
  return blocks()
    .map(({ selector, body }) => ({
      selector,
      roles: [...body.matchAll(/^\s+(--palette-[a-z-]+):/gm)].map(([, role]) => role),
      colors: Object.fromEntries(
        [...body.matchAll(/^\s+--palette-([a-z-]+): (#[0-9a-f]{6});/gm)].map(([, role = '', hex = '']) => [role, hex])
      ),
    }))
    .filter((block) => block.roles.length > 0);
}

function chartSeries(...selectors: string[]) {
  const series: Record<string, string> = {};
  for (const { selector, body } of blocks()) {
    if (!selectors.includes(selector)) continue;
    for (const [, slot = '', role = ''] of body.matchAll(/^\s+--chart-(\d): var\(--palette-([a-z-]+)\);/gm)) {
      series[slot] = role;
    }
  }
  return Object.keys(series)
    .sort()
    .map((slot) => series[slot]);
}

function tokensReading(role: string) {
  return [...css.matchAll(new RegExp(`^\\s+(--[a-z0-9-]+): var\\(${role}\\);`, 'gm'))].map(([, token]) => token);
}

function luminance(hex: string) {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    if (channel <= 0.04045) return channel / 12.92;
    return ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first = '', second = '') {
  const lighter = Math.max(luminance(first), luminance(second));
  const darker = Math.min(luminance(first), luminance(second));
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Theme palettes', () => {
  test('Barro, Favo and Lila, dark and light, each define every color role', () => {
    const palettes = paletteBlocks();
    const barroSlate = palettes[0];
    expect(palettes.map((block) => block.selector)).toEqual([
      ':root',
      '[data-theme="light"]',
      '[data-palette="favo"]',
      '[data-palette="favo"][data-theme="light"]',
      '[data-palette="lila"]',
      '[data-palette="lila"][data-theme="light"]',
    ]);
    expect(barroSlate?.roles).toHaveLength(35);
    for (const block of palettes) {
      expect([...block.roles].sort()).toEqual([...(barroSlate?.roles ?? [])].sort());
      expect(Object.keys(block.colors)).toHaveLength(35);
    }
  });

  test('each palette draws its chart series in the order the dataviz validator cleared for it', () => {
    const barro = chartSeries(':root');
    const favo = chartSeries(':root', '[data-palette="favo"]');
    const lila = chartSeries(':root', '[data-palette="lila"]');
    expect(barro).toEqual(['function', 'keyword', 'type', 'constant', 'string', 'regex', 'param']);
    expect(favo).toEqual(['function', 'keyword', 'type', 'regex', 'constant', 'string', 'param']);
    expect(lila).toEqual(['function', 'constant', 'type', 'keyword', 'param', 'regex', 'string']);
  });

  test('errors, success and info use the status colors of each palette, not its code colors', () => {
    expect(tokensReading('--palette-danger')).toEqual(['--destructive']);
    expect(tokensReading('--palette-success')).toEqual(['--success']);
    expect(tokensReading('--palette-info')).toEqual(['--info']);
  });

  test('text on primary buttons comes from the onFill of each palette', () => {
    expect(tokensReading('--palette-on-fill')).toEqual(['--primary-foreground']);
  });

  test('status and brand text reads on its soft background in every palette', () => {
    for (const { selector, colors } of paletteBlocks()) {
      for (const status of Statuses) {
        expect(
          contrast(colors[status], colors[`${status}-soft`]),
          `${status} on its soft background in ${selector}`
        ).toBeGreaterThanOrEqual(4.5);
      }
      expect(
        contrast(colors['accent-text'], colors['accent-soft']),
        `brand text on its soft background in ${selector}`
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('text on a primary button reads in every palette', () => {
    for (const { selector, colors } of paletteBlocks()) {
      for (const fill of ['fill', 'fill-hover']) {
        expect(contrast(colors['on-fill'], colors[fill]), `text on ${fill} in ${selector}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
