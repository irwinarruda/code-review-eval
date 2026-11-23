import type { StateCreator } from 'zustand';
import { Palette, Theme } from '~/client/shared/app/entities/Prefs';
import { container } from '~/client/shared/container';

export interface PrefsService {
  theme: Theme;
  palette: Palette;
  isPrefsHydrated: boolean;
  hydratePrefs: () => void;
  toggleTheme: () => void;
  choosePalette: (palette: Palette) => void;
}

export const createPrefsService: StateCreator<PrefsService> = (set, get) => ({
  theme: Theme.Dark,
  palette: Palette.Barro,
  isPrefsHydrated: false,
  hydratePrefs() {
    const { isPrefsHydrated } = get();
    if (isPrefsHydrated) return;
    const gateway = container.get('PrefsGateway');
    set({ theme: gateway.readTheme(), palette: gateway.readPalette(), isPrefsHydrated: true });
  },
  toggleTheme() {
    const { theme } = get();
    const next = theme === Theme.Light ? Theme.Dark : Theme.Light;
    container.get('PrefsGateway').persistTheme(next);
    set({ theme: next, isPrefsHydrated: true });
  },
  choosePalette(palette) {
    container.get('PrefsGateway').persistPalette(palette);
    set({ palette });
  },
});
