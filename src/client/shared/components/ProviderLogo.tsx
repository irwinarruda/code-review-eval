import { cn } from '~/client/shared/components/ui/lib/utils';
import { Brand, brandOf, harnessLabel } from '~/client/shared/utils/Contestant';
import type { ValueOf } from '~/domain/shared/value-of';

export const ProviderLogoSize = {
  Row: 'row',
  Rail: 'rail',
} as const;
export type ProviderLogoSize = ValueOf<typeof ProviderLogoSize>;

type BrandLook = {
  label: string;
  file: string;
  hasOwnColor: boolean;
};

const BrandLooks: Record<Brand, BrandLook> = {
  [Brand.Claude]: { label: 'Claude', file: '/brand/providers/claude.svg', hasOwnColor: true },
  [Brand.Gemini]: { label: 'Gemini', file: '/brand/providers/gemini.svg', hasOwnColor: true },
  [Brand.OpenAI]: { label: 'OpenAI', file: '/brand/providers/openai.svg', hasOwnColor: false },
  [Brand.OpenCode]: { label: 'opencode', file: '/brand/providers/opencode.svg', hasOwnColor: false },
};

const SizeClassNames: Record<ProviderLogoSize, string> = {
  [ProviderLogoSize.Row]: 'size-4',
  [ProviderLogoSize.Rail]: 'size-5',
};

export function ProviderLogo({
  className,
  harness,
  model,
  size = ProviderLogoSize.Row,
}: {
  className?: string;
  harness: string;
  model?: string;
  size?: ProviderLogoSize;
}) {
  const brand = brandOf(harness, model);
  const look = brand && BrandLooks[brand];
  if (!look) {
    return (
      <span
        aria-hidden="true"
        title={harnessLabel(harness)}
        className={cn(
          'inline-flex shrink-0 select-none items-center justify-center rounded-sm border border-border font-semibold text-2xs text-muted-foreground leading-none',
          SizeClassNames[size],
          className
        )}
      >
        {harness.slice(0, 2).toUpperCase()}
      </span>
    );
  }
  const image = `url(${look.file})`;
  const style = look.hasOwnColor
    ? { backgroundImage: image, backgroundSize: 'contain', backgroundRepeat: 'no-repeat', backgroundPosition: 'center' }
    : { maskImage: image, maskSize: 'contain', maskRepeat: 'no-repeat', maskPosition: 'center' };

  return (
    <span
      aria-hidden="true"
      title={look.label}
      style={style}
      className={cn(
        'inline-block shrink-0 select-none',
        !look.hasOwnColor && 'bg-foreground',
        SizeClassNames[size],
        className
      )}
    />
  );
}
