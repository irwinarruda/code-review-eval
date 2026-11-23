'use client';

import { cn } from '~/client/shared/components/ui/lib/utils';
import type { ChangeDTO } from '~/contracts/http/results/site';
import { Verdict } from '~/domain/judging/verdict';

export function PullRequestFilter({
  changes,
  onClear,
  onToggle,
  selectedIds,
}: {
  changes: ChangeDTO[];
  onClear: () => void;
  onToggle: (id: string) => void;
  selectedIds: string[];
}) {
  if (changes.length < 2) {
    return undefined;
  }
  const isAll = selectedIds.length === 0;

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <p className="m-0 font-medium text-foreground text-sm">Filter by pull request</p>
        <p className="m-0 text-muted-foreground text-xs">
          {isAll
            ? `Merged across all ${changes.length} pull requests`
            : `${selectedIds.length} of ${changes.length} selected — click more to merge`}
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pull request filter">
        <button
          type="button"
          aria-pressed={isAll}
          onClick={onClear}
          className={cn(
            'min-h-9 cursor-pointer rounded-lg border px-2.5 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:min-h-7',
            isAll
              ? 'border-brand/50 bg-brand-soft font-medium text-brand-text'
              : 'border-border bg-input/30 text-muted-foreground hover:text-foreground'
          )}
        >
          All PRs ({changes.length})
        </button>
        {changes.map((change) => {
          const isSelected = selectedIds.includes(change.id);
          const confirmed = change.problems.filter((problem) => problem.verdict === Verdict.Fix).length;
          return (
            <button
              key={change.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onToggle(change.id)}
              className={cn(
                'flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:min-h-7',
                isSelected
                  ? 'border-brand/50 bg-brand-soft font-medium text-brand-text'
                  : 'border-border bg-input/30 text-muted-foreground hover:text-foreground'
              )}
              title={change.title}
            >
              <span className="font-mono">
                {change.repo.split('/')[1] ?? change.repo}#{change.number}
              </span>
              <span className="text-[11px] opacity-75">
                {confirmed} fix · {change.runs.length}r
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
