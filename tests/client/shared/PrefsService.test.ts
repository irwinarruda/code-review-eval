import { describe, expect, test } from 'bun:test';
import { create } from 'zustand';
import { Palette, type Prefs, Theme } from '~/client/shared/app/entities/Prefs';
import type { PrefsGateway } from '~/client/shared/app/gateways/PrefsGateway';
import { createPrefsService, type PrefsService } from '~/client/shared/app/services/PrefsService';
import { container } from '~/client/shared/container';

function createStore(saved: Prefs) {
  const stored = { ...saved };
  const gateway: PrefsGateway = {
    readTheme: () => stored.theme,
    persistTheme(theme) {
      stored.theme = theme;
    },
    readPalette: () => stored.palette,
    persistPalette(palette) {
      stored.palette = palette;
    },
  };
  container.register('PrefsGateway', gateway);
  return { stored, store: create<PrefsService>()(createPrefsService) };
}

describe('PrefsService', () => {
  test('starts on dark Barro and takes the saved theme and palette when hydrated', () => {
    const { store } = createStore({ theme: Theme.Light, palette: Palette.Lila });
    expect(store.getState().theme).toBe(Theme.Dark);
    expect(store.getState().palette).toBe(Palette.Barro);
    store.getState().hydratePrefs();
    expect(store.getState().theme).toBe(Theme.Light);
    expect(store.getState().palette).toBe(Palette.Lila);
  });

  test('saves the chosen palette and leaves the theme alone', () => {
    const { stored, store } = createStore({ theme: Theme.Light, palette: Palette.Barro });
    store.getState().hydratePrefs();
    store.getState().choosePalette(Palette.Lila);
    expect(store.getState().palette).toBe(Palette.Lila);
    expect(stored).toEqual({ theme: Theme.Light, palette: Palette.Lila });
    store.getState().choosePalette(Palette.Favo);
    expect(store.getState().palette).toBe(Palette.Favo);
    expect(store.getState().theme).toBe(Theme.Light);
    expect(stored).toEqual({ theme: Theme.Light, palette: Palette.Favo });
  });

  test('toggling the theme keeps the chosen palette', () => {
    const { stored, store } = createStore({ theme: Theme.Dark, palette: Palette.Favo });
    store.getState().hydratePrefs();
    store.getState().toggleTheme();
    expect(store.getState().theme).toBe(Theme.Light);
    expect(store.getState().palette).toBe(Palette.Favo);
    expect(stored).toEqual({ theme: Theme.Light, palette: Palette.Favo });
  });
});
