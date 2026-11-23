'use client';

import { Palette } from '~/client/shared/app/entities/Prefs';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { usePrefs } from '~/client/shared/hooks/usePrefs';
import { useApp } from '~/client/shared/stores/app';
import { TerminalChromeButton } from './TerminalChromeButton';

const Swatches: Record<Palette, string> = {
  [Palette.Barro]: 'bg-swatch-barro',
  [Palette.Favo]: 'bg-swatch-favo',
  [Palette.Lila]: 'bg-swatch-lila',
};

const Labels: Record<Palette, string> = {
  [Palette.Barro]: 'Barro theme',
  [Palette.Favo]: 'Favo theme',
  [Palette.Lila]: 'Lila theme',
};

const Palettes = Object.values(Palette);

export function PalettePicker() {
  const prefs = usePrefs();
  const choosePalette = useApp((state) => state.choosePalette);

  return (
    <fieldset aria-label="Theme" className="flex items-center">
      {Palettes.map((palette) => (
        <TerminalChromeButton
          key={palette}
          className="group max-sm:w-8 max-[22rem]:w-6"
          onClick={() => choosePalette(palette)}
          pressed={prefs.palette === palette}
          title={Labels[palette]}
        >
          <span
            aria-hidden="true"
            className={cn(
              'size-2.5 rounded-full outline-offset-2 group-aria-pressed:outline-2 group-aria-pressed:outline-muted-foreground',
              Swatches[palette]
            )}
          />
        </TerminalChromeButton>
      ))}
    </fieldset>
  );
}
