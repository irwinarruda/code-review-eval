import { Grid3x3 } from 'lucide-react';
import Link from 'next/link';
import { buildRunMatrix, runPath } from '~/client/modules/bench/parsers/RunMatrix';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { IntegrityIcon, integrityLabel } from '~/client/shared/components/IntegrityBadge';
import { ListEmptyState } from '~/client/shared/components/ListEmptyState';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import { useApp } from '~/client/shared/stores/app';
import { indexContestants } from '~/client/shared/utils/Contestant';
import { Missing } from '~/client/shared/utils/Format';
import type { BenchRunDTO } from '~/contracts/http/bench/bench';

function RunChip({ run }: { run: BenchRunDTO }) {
  const confirmed = run.confirmed ?? Missing;
  const label = `Trial ${run.trial}: ${confirmed} of ${run.issues} issues confirmed, integrity ${integrityLabel(run.integrity).toLowerCase()}${run.isScored ? '' : ', voided'}`;

  return (
    <Link
      href={runPath(run.pr, run.contestant, run.trial)}
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex h-11 items-center gap-1 rounded-md border border-border bg-input/30 px-2 text-foreground text-xs tabular-nums outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:h-7 pointer-fine:px-1.5',
        !run.isScored && 'border-destructive-line text-muted-foreground line-through'
      )}
    >
      <IntegrityIcon className="size-3.5" integrity={run.integrity} />
      {confirmed}/{run.issues}
    </Link>
  );
}

export function RunMatrixPanel() {
  const pullRequests = useApp((state) => state.benchPullRequests);
  const contestants = useApp((state) => state.benchContestants);
  const runs = useApp((state) => state.benchRuns);
  const matrix = buildRunMatrix(pullRequests, contestants, runs);
  const index = indexContestants(contestants);

  return (
    <section aria-labelledby="runs-heading" className="min-w-0">
      <SectionHeading
        id="runs-heading"
        count={runs.length}
        description="One chip per trial: confirmed issues out of reported ones, with the integrity verdict. A struck chip was voided. Open a chip to read the review and the agent's thread."
      >
        Runs
      </SectionHeading>
      {matrix.rows.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pull request</TableHead>
                {matrix.contestants.map((contestant) => (
                  <TableHead key={contestant.slug} className="font-normal">
                    <ContestantLabel index={index} isCompact slug={contestant.slug} />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {matrix.rows.map((row) => (
                <TableRow key={row.pullRequest.id}>
                  <TableCell className="max-w-36 sm:max-w-48">
                    <span className="block truncate font-medium text-foreground">{row.pullRequest.title}</span>
                    <span className="block truncate font-mono text-muted-foreground text-xs">
                      {row.pullRequest.repo}#{row.pullRequest.number}
                    </span>
                  </TableCell>
                  {row.cells.map((cell, position) => (
                    <TableCell key={matrix.contestants[position]?.slug}>
                      <span className="flex gap-1">
                        {cell.map((run) => (
                          <RunChip key={run.trial} run={run} />
                        ))}
                        {cell.length === 0 && <span className="text-faint">{Missing}</span>}
                      </span>
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <ListEmptyState
          className="rounded-xl border border-border border-solid bg-card py-8"
          description="Finished review runs appear here, one cell per pull request and contestant."
          icon={Grid3x3}
          title="No run exists yet"
        />
      )}
    </section>
  );
}
