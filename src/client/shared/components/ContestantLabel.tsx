import { EffortMark } from '~/client/shared/components/EffortGlyph';
import { ProviderLogo } from '~/client/shared/components/ProviderLogo';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { type ContestantIndex, harnessLabel, modelName } from '~/client/shared/utils/Contestant';

export function ContestantLabel({
  className,
  index,
  isCompact = false,
  isEffortNamed = false,
  slug,
  withHarness = false,
}: {
  className?: string;
  index: ContestantIndex;
  isCompact?: boolean;
  isEffortNamed?: boolean;
  slug: string;
  withHarness?: boolean;
}) {
  const info = index[slug];
  if (!info) return <span className={cn('min-w-0 truncate font-mono text-foreground text-xs', className)}>{slug}</span>;
  const model = modelName(info.model);

  return (
    <span className={cn('inline-flex min-w-0 max-w-full items-center gap-2 align-middle', className)}>
      <ProviderLogo harness={info.harness} model={info.model} />
      <span className={cn('min-w-0 truncate text-foreground', !isCompact && 'font-medium')}>
        {model.name}
        <span className="sr-only">, {harnessLabel(info.harness)}</span>
      </span>
      {model.vendor && !isCompact && (
        <span className="min-w-0 shrink truncate text-muted-foreground text-xs">{model.vendor}</span>
      )}
      <EffortMark
        effort={info.effort}
        isCompact={isCompact && !isEffortNamed}
        wordClassName={isEffortNamed ? undefined : 'max-sm:sr-only'}
      />
      {withHarness && (
        <span aria-hidden="true" className="shrink-0 text-muted-foreground text-xs max-md:hidden">
          {harnessLabel(info.harness)}
        </span>
      )}
    </span>
  );
}
