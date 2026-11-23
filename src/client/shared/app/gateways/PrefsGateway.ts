import type { Palette, Theme } from '~/client/shared/app/entities/Prefs';

export interface PrefsGateway {
  readTheme(): Theme;
  persistTheme(theme: Theme): void;
  readPalette(): Palette;
  persistPalette(palette: Palette): void;
}
