import { Search } from 'lucide-react';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { groupByHarness } from '~/client/modules/bench/parsers/ContestantFilter';
import { buildModelRows, defaultSlugs, effortSlugs, filterModelRows } from '~/client/modules/bench/parsers/ModelRows';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { Button } from '~/client/shared/components/ui/button';
import { Input } from '~/client/shared/components/ui/input';
import { useApp } from '~/client/shared/stores/app';
import { harnessLabel } from '~/client/shared/utils/Contestant';
import { AllHarnesses, ContestantPickerRail } from './ContestantPickerRail';
import { ContestantPickerRow } from './ContestantPickerRow';

export function ContestantPicker() {
  const models = useApp((state) => state.benchModels);
  const contestants = useApp((state) => state.benchContestants);
  const selectedSlugs = useApp((state) => state.selectedContestantSlugs);
  const toggleModel = useApp((state) => state.toggleModel);
  const toggleContestant = useApp((state) => state.toggleContestant);
  const selectContestants = useApp((state) => state.selectContestants);
  const deselectContestants = useApp((state) => state.deselectContestants);
  const [activeHarness, setActiveHarness] = useState<string>(AllHarnesses);
  const [query, setQuery] = useState('');
  const [highlightedKey, setHighlightedKey] = useState<string>();
  const searchRef = useRef<HTMLInputElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const isAll = activeHarness === AllHarnesses;
  const groups = groupByHarness(contestants, selectedSlugs);
  const rows = buildModelRows(models, contestants, selectedSlugs);
  const visible = filterModelRows(rows, isAll ? undefined : activeHarness, query);
  const visibleKeys = visible.map((row) => row.key);
  const highlighted = visible.find((row) => row.key === highlightedKey) ?? visible[0];
  const selectedVisible = visible.filter((row) => row.isSelected).length;
  const scope = isAll ? 'all providers' : harnessLabel(activeHarness);

  function optionId(key: string) {
    return `${listId}-${key.replace(/[^a-zA-Z0-9]+/g, '-')}`;
  }

  function onHighlightMove(position: number) {
    const next = visible[Math.min(visible.length - 1, Math.max(0, position))];
    if (!next) return;
    setHighlightedKey(next.key);
    document.getElementById(optionId(next.key))?.scrollIntoView({ block: 'nearest' });
  }

  function onHarnessSelect(harness: string) {
    setActiveHarness(harness);
    setHighlightedKey(undefined);
  }

  function onSearchFocus() {
    searchRef.current?.focus();
  }

  function onQueryChange(value: string) {
    setQuery(value);
    setHighlightedKey(undefined);
  }

  function onSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const position = highlighted ? visibleKeys.indexOf(highlighted.key) : -1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      onHighlightMove(position + 1);
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      onHighlightMove(position - 1);
    }
    if (event.key === 'Home' && query === '') {
      event.preventDefault();
      onHighlightMove(0);
    }
    if (event.key === 'End' && query === '') {
      event.preventDefault();
      onHighlightMove(visible.length - 1);
    }
    if (event.key === 'Enter' && highlighted) {
      event.preventDefault();
      toggleModel(highlighted.harness, highlighted.model);
    }
    if (event.key === 'Escape' && query !== '') {
      event.preventDefault();
      onQueryChange('');
    }
    if (event.key === 'ArrowLeft' && query === '') {
      event.preventDefault();
      const rail = railRef.current;
      const button =
        rail?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ?? rail?.querySelector('button');
      button?.focus();
    }
  }

  return (
    <section aria-labelledby="contestants-heading" className="min-w-0">
      <div className="flex min-h-11 items-start pointer-fine:min-h-7">
        <SectionHeading
          id="contestants-heading"
          description={`${selectedSlugs.length} selected across ${models.length} models. Pick a model, then the efforts to run it at.`}
        >
          Contestants
        </SectionHeading>
      </div>
      <div className="flex h-96 overflow-hidden rounded-xl border border-border bg-card">
        <ContestantPickerRail
          activeHarness={activeHarness}
          groups={groups}
          onFocusSearch={onSearchFocus}
          onSelect={onHarnessSelect}
          railRef={railRef}
        />
        <div className="flex min-w-0 flex-1 flex-col border-border border-l">
          <div className="flex shrink-0 items-center gap-1 border-border border-b pr-1 pl-3">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <Input
              aria-activedescendant={highlighted ? optionId(highlighted.key) : undefined}
              aria-autocomplete="list"
              aria-controls={listId}
              aria-expanded="true"
              aria-label={`Search models in ${scope}`}
              autoCapitalize="none"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-none border-0 bg-transparent px-1.5 focus-visible:ring-0 pointer-fine:h-10"
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={onSearchKeyDown}
              placeholder="Search models..."
              ref={searchRef}
              role="combobox"
              spellCheck={false}
              type="search"
              value={query}
            />
            <Button
              disabled={selectedVisible === visible.length}
              onClick={() => selectContestants(defaultSlugs(visible))}
              size="xs"
              type="button"
              variant="ghost"
            >
              Select all
            </Button>
            <Button
              disabled={selectedVisible === 0}
              onClick={() => deselectContestants(effortSlugs(visible))}
              size="xs"
              type="button"
              variant="ghost"
            >
              Clear
            </Button>
          </div>
          <ul
            aria-label={`Models in ${scope}`}
            aria-multiselectable="true"
            className="m-0 min-h-0 flex-1 list-none overflow-y-auto overscroll-contain p-1"
            id={listId}
            role="listbox"
          >
            {visible.map((row) => (
              <ContestantPickerRow
                key={row.key}
                id={optionId(row.key)}
                isHighlighted={row.key === highlighted?.key}
                onEffortToggle={toggleContestant}
                onHighlight={setHighlightedKey}
                onModelToggle={toggleModel}
                row={row}
                withHarness={isAll}
              />
            ))}
            {visible.length === 0 && (
              <li className="px-2 py-6 text-center text-muted-foreground text-sm" role="presentation">
                {models.length === 0 ? 'No model is configured.' : 'No model matches this search.'}
              </li>
            )}
          </ul>
          <p className="m-0 hidden shrink-0 gap-3 border-border border-t px-3 py-1.5 text-muted-foreground text-xs pointer-fine:flex">
            <span>↑↓ move</span>
            <span>Enter toggle model</span>
            <span>click an effort to add it</span>
            <span>← providers</span>
          </p>
        </div>
      </div>
    </section>
  );
}
