import { Check } from 'lucide-react';
import type { ModelRow } from '~/client/modules/bench/parsers/ModelRows';
import { EffortGlyph } from '~/client/shared/components/EffortGlyph';
import { ProviderLogo } from '~/client/shared/components/ProviderLogo';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { harnessLabel, modelName } from '~/client/shared/utils/Contestant';
import { effortLevel } from '~/client/shared/utils/Effort';

export function ContestantPickerRow({
  id,
  isHighlighted,
  onEffortToggle,
  onHighlight,
  onModelToggle,
  row,
  withHarness,
}: {
  id: string;
  isHighlighted: boolean;
  onEffortToggle: (slug: string) => void;
  onHighlight: (key: string) => void;
  onModelToggle: (harness: string, model: string) => void;
  row: ModelRow;
  withHarness: boolean;
}) {
  const model = modelName(row.model);
  const efforts = row.efforts.filter((choice) => choice.effort !== '');

  return (
    <li
      aria-selected={row.isSelected}
      className={cn(
        'flex min-h-11 cursor-pointer select-none flex-wrap items-center gap-x-2 gap-y-1.5 rounded-md px-2 py-1.5 text-sm pointer-fine:min-h-9',
        isHighlighted && 'bg-accent'
      )}
      id={id}
      onClick={() => onModelToggle(row.harness, row.model)}
      onPointerMove={() => onHighlight(row.key)}
      role="option"
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded-sm border-[1.5px] border-muted-foreground/70 transition-colors',
          row.isSelected && 'border-primary bg-primary text-primary-foreground'
        )}
      >
        {row.isSelected && <Check className="size-3.5" />}
      </span>
      <ProviderLogo harness={row.harness} model={row.model} />
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className={cn('min-w-0 truncate text-foreground', row.isSelected && 'font-medium')}>{model.name}</span>
        {model.vendor && <span className="min-w-0 shrink truncate text-muted-foreground text-xs">{model.vendor}</span>}
        {withHarness && (
          <span className="shrink-0 text-muted-foreground text-xs max-sm:sr-only">{harnessLabel(row.harness)}</span>
        )}
      </span>
      {efforts.length > 0 && (
        <span className="flex basis-full flex-wrap items-center gap-1 pl-12">
          {efforts.map((choice) => {
            const level = effortLevel(choice.effort);
            return (
              <button
                key={choice.slug}
                aria-label={`${model.name} at ${choice.effort} effort`}
                aria-pressed={choice.isSelected}
                className={cn(
                  'inline-flex h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-1.5 text-muted-foreground text-xs outline-none transition-colors hover:bg-background hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:h-6',
                  choice.isSelected &&
                    'border-brand/25 bg-brand-soft text-brand-text hover:bg-brand-soft hover:text-brand-text'
                )}
                onClick={(event) => {
                  event.stopPropagation();
                  onEffortToggle(choice.slug);
                }}
                type="button"
              >
                {level && <EffortGlyph count={level.count} filled={level.filled} />}
                {choice.effort}
              </button>
            );
          })}
        </span>
      )}
    </li>
  );
}
