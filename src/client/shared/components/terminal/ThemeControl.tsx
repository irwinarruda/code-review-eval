'use client';

import { Moon, Sun } from 'lucide-react';
import { Theme } from '~/client/shared/app/entities/Prefs';
import { usePrefs } from '~/client/shared/hooks/usePrefs';
import { useApp } from '~/client/shared/stores/app';
import { TerminalChromeButton } from './TerminalChromeButton';

export function ThemeControl() {
  const prefs = usePrefs();
  const toggleTheme = useApp((state) => state.toggleTheme);
  const isLight = prefs.theme === Theme.Light;

  return (
    <TerminalChromeButton onClick={toggleTheme} title={isLight ? 'Use dark theme' : 'Use light theme'}>
      {isLight ? <Sun /> : <Moon />}
    </TerminalChromeButton>
  );
}
