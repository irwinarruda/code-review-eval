import { useEffect } from 'react';
import type { Prefs } from '~/client/shared/app/entities/Prefs';
import { useApp } from '~/client/shared/stores/app';

export function usePrefs(): Prefs {
  const theme = useApp((state) => state.theme);
  const palette = useApp((state) => state.palette);
  const hydratePrefs = useApp((state) => state.hydratePrefs);

  useEffect(() => {
    hydratePrefs();
  }, []);

  return { theme, palette };
}
