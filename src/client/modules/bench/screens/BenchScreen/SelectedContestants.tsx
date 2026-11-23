import { X } from 'lucide-react';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { useApp } from '~/client/shared/stores/app';
import { contestantName, indexContestants } from '~/client/shared/utils/Contestant';

export function SelectedContestants() {
  const contestants = useApp((state) => state.benchContestants);
  const selectedSlugs = useApp((state) => state.selectedContestantSlugs);
  const toggleContestant = useApp((state) => state.toggleContestant);
  const index = indexContestants(contestants);
  const selected = contestants.filter((contestant) => selectedSlugs.includes(contestant.slug));
  if (selected.length === 0) return undefined;

  return (
    <ul aria-label="Selected contestants" className="m-0 flex list-none flex-wrap gap-1.5 p-0">
      {selected.map((contestant) => (
        <li key={contestant.slug} className="min-w-0">
          <button
            aria-label={`Remove ${contestantName(contestant.slug, index)}`}
            className="group inline-flex h-11 max-w-full cursor-pointer items-center gap-1.5 rounded-md border border-border bg-input/30 pr-1.5 pl-1 text-xs outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:h-7"
            onClick={() => toggleContestant(contestant.slug)}
            type="button"
          >
            <ContestantLabel index={index} isCompact isEffortNamed slug={contestant.slug} />
            <X className="size-3 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
