import { cn } from '~/client/shared/components/ui/lib/utils';
import { effortBarHeights, effortLevel } from '~/client/shared/utils/Effort';

const GlyphHeight = 12;
const BaselineInset = 2;
const BarWidth = 2;
const BarStep = 4;

export function EffortGlyph({ count, filled }: { count: number; filled: number }) {
  const width = BarStep * count - BarWidth;
  const tallest = GlyphHeight - BaselineInset;

  return (
    <svg
      aria-hidden="true"
      className="shrink-0 text-current"
      height={GlyphHeight}
      viewBox={`0 0 ${width} ${GlyphHeight}`}
      width={width}
    >
      {effortBarHeights(count, tallest).map((barHeight, index) => (
        <rect
          key={barHeight}
          fill="currentColor"
          height={barHeight}
          opacity={index < filled ? 1 : 0.35}
          width={BarWidth}
          x={index * BarStep}
          y={tallest - barHeight}
        />
      ))}
    </svg>
  );
}

export function EffortMark({
  className,
  effort,
  isCompact = false,
  wordClassName,
}: {
  className?: string;
  effort: string;
  isCompact?: boolean;
  wordClassName?: string;
}) {
  const level = effortLevel(effort);
  if (!effort) return undefined;
  if (!level) {
    return (
      <span
        className={cn(
          'shrink-0 rounded-sm border border-border px-1 text-muted-foreground text-xs leading-snug',
          className
        )}
      >
        {effort}
      </span>
    );
  }

  return (
    <span
      className={cn('inline-flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs', className)}
      title={`${effort} effort`}
    >
      <EffortGlyph count={level.count} filled={level.filled} />
      <span className={cn(isCompact && 'sr-only', wordClassName)}>{effort}</span>
    </span>
  );
}
