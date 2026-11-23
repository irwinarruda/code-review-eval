import { Toolbar } from '@base-ui/react/toolbar';
import { Layers } from 'lucide-react';
import { type KeyboardEvent, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import type { HarnessGroup } from '~/client/modules/bench/parsers/ContestantFilter';
import { ProviderLogo, ProviderLogoSize } from '~/client/shared/components/ProviderLogo';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/client/shared/components/ui/tooltip';
import { harnessLabel } from '~/client/shared/utils/Contestant';

export const AllHarnesses = 'all';

const IndicatorHeight = 20;

function RailButton({
  children,
  count,
  isActive,
  label,
  onSelect,
  value,
}: {
  children: ReactNode;
  count: number;
  isActive: boolean;
  label: string;
  onSelect: (value: string) => void;
  value: string;
}) {
  const name = `${label}, ${count} selected`;

  return (
    <div className="relative w-full" data-rail-item={value}>
      <Tooltip>
        <TooltipTrigger
          render={
            <Toolbar.Button
              aria-label={name}
              aria-pressed={isActive}
              className="relative flex aspect-square w-full cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground aria-pressed:text-foreground"
              onClick={() => onSelect(value)}
              type="button"
            />
          }
        >
          {children}
          {count > 0 && (
            <span className="pointer-events-none absolute right-0.5 bottom-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-card bg-brand-soft px-0.5 font-semibold text-2xs text-brand-text leading-none tabular-nums">
              {count}
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent side="left" sideOffset={8}>
          {name}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

export function ContestantPickerRail({
  activeHarness,
  groups,
  onFocusSearch,
  onSelect,
  railRef,
}: {
  activeHarness: string;
  groups: HarnessGroup[];
  onFocusSearch: () => void;
  onSelect: (harness: string) => void;
  railRef: RefObject<HTMLDivElement | null>;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [indicatorTop, setIndicatorTop] = useState<number>();
  const selected = groups.reduce((total, group) => total + group.selected, 0);

  function onRailKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'ArrowRight' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onFocusSearch();
  }

  useLayoutEffect(() => {
    const items = contentRef.current?.querySelectorAll<HTMLElement>('[data-rail-item]') ?? [];
    const active = [...items].find((item) => item.dataset.railItem === activeHarness);
    setIndicatorTop(active ? active.offsetTop + active.offsetHeight / 2 - IndicatorHeight / 2 : undefined);
  }, [activeHarness, groups.length]);

  return (
    <Toolbar.Root
      aria-label="Providers"
      className="w-13 shrink-0 overflow-y-auto bg-muted/30 pointer-fine:w-11"
      onKeyDown={onRailKeyDown}
      orientation="vertical"
      ref={railRef}
    >
      <div ref={contentRef} className="relative flex min-h-full flex-col gap-1 p-1">
        {indicatorTop !== undefined && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 z-10 h-5 w-0.5 rounded-full bg-brand transition-[top] duration-200 ease-out motion-reduce:transition-none"
            style={{ top: indicatorTop }}
          />
        )}
        <RailButton
          count={selected}
          isActive={activeHarness === AllHarnesses}
          label="All providers"
          onSelect={onSelect}
          value={AllHarnesses}
        >
          <Layers className="size-5" aria-hidden="true" />
        </RailButton>
        <div aria-hidden="true" className="border-border border-b" />
        {groups.map((group) => (
          <RailButton
            key={group.harness}
            count={group.selected}
            isActive={activeHarness === group.harness}
            label={harnessLabel(group.harness)}
            onSelect={onSelect}
            value={group.harness}
          >
            <ProviderLogo harness={group.harness} size={ProviderLogoSize.Rail} />
          </RailButton>
        ))}
      </div>
    </Toolbar.Root>
  );
}
