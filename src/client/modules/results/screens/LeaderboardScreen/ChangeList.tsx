import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { formatCount } from '~/client/shared/utils/Format';
import type { ChangeDTO } from '~/contracts/http/results/site';
import { Verdict } from '~/domain/judging/verdict';

export function ChangeList({ changes }: { changes: ChangeDTO[] }) {
  return (
    <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0">
      {changes.map((change) => {
        const confirmed = change.problems.filter((problem) => problem.verdict === Verdict.Fix).length;
        return (
          <li key={change.id}>
            <Link
              href={`/changes/${encodeURIComponent(change.id)}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-foreground text-sm">{change.title}</span>
                <span className="mt-0.5 flex min-w-0 flex-wrap gap-x-2 text-muted-foreground text-xs">
                  <span className="font-mono">
                    {change.repo}#{change.number}
                  </span>
                  <span>
                    {formatCount(change.problems.length)} problems, {formatCount(confirmed)} confirmed
                  </span>
                  <span>{formatCount(change.runs.length)} runs</span>
                </span>
              </span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
