import { Palette, Theme } from '~/client/shared/app/entities/Prefs';
import type { PrefsGateway } from '~/client/shared/app/gateways/PrefsGateway';

const ThemeStorageKey = 'code-review-eval-theme';
const PaletteStorageKey = 'code-review-eval-palette';
const Palettes = Object.values(Palette);

export const PrefsBootScript = `try{var d=document.documentElement.dataset,t=localStorage.getItem(${JSON.stringify(ThemeStorageKey)}),p=localStorage.getItem(${JSON.stringify(PaletteStorageKey)});if(t!=="${Theme.Light}"&&t!=="${Theme.Dark}"){t=matchMedia("(prefers-color-scheme: light)").matches?"${Theme.Light}":"${Theme.Dark}"}d.theme=t;if(${JSON.stringify(Palettes)}.indexOf(p)>=0){d.palette=p}}catch(e){}`;

export const storagePrefsGateway: PrefsGateway = {
  readTheme(): Theme {
    if (typeof document === 'undefined') return Theme.Dark;
    return document.documentElement.dataset.theme === Theme.Light ? Theme.Light : Theme.Dark;
  },

  persistTheme(theme: Theme): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(ThemeStorageKey, theme);
  },

  readPalette(): Palette {
    if (typeof document === 'undefined') return Palette.Barro;
    const { palette } = document.documentElement.dataset;
    return Palettes.find((item) => item === palette) ?? Palette.Barro;
  },

  persistPalette(palette: Palette): void {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.palette = palette;
    localStorage.setItem(PaletteStorageKey, palette);
  },
};
