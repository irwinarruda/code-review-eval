import type { ValueOf } from '~/domain/shared/value-of';

export const Theme = {
  Dark: 'dark',
  Light: 'light',
} as const;
export type Theme = ValueOf<typeof Theme>;

export const Palette = {
  Barro: 'barro',
  Favo: 'favo',
  Lila: 'lila',
} as const;
export type Palette = ValueOf<typeof Palette>;

export type Prefs = {
  theme: Theme;
  palette: Palette;
};
