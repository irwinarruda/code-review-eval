import { ExternalLink } from 'lucide-react';
import { sortProblems } from '~/client/modules/results/parsers/Problems';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { AppPath, AppShell } from '~/client/shared/components/terminal/AppShell';
import { TerminalPageHeader } from '~/client/shared/components/terminal/TerminalPageHeader';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { formatCompact, formatCost, formatCount, formatDuration } from '~/client/shared/utils/Format';
import type { ChangeDTO } from '~/contracts/http/results/site';
import { ProblemList } from './ProblemList';
import { RunTable } from './RunTable';

export function ChangeScreen({
  change,
  index,
  isLocal,
}: {
  change: ChangeDTO;
  index: ContestantIndex;
  isLocal: boolean;
}) {
  const problems = sortProblems(change.problems);
  const judgeRuns = change.judgeRuns ?? [];

  return (
    <AppShell activePath={AppPath.Results} isLocal={isLocal}>
      <TerminalPageHeader
        backLink={{ href: AppPath.Results, label: 'Results' }}
        heading={change.title}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href={change.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-info underline-offset-4 hover:underline"
            >
              {change.repo}#{change.number}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <span className="tabular-nums">
              <span className="text-success">+{formatCount(change.additions)}</span>{' '}
              <span className="text-destructive">−{formatCount(change.deletions)}</span>
            </span>
          </span>
        }
      />
      <div className="flex min-w-0 flex-col gap-8">
        <section aria-labelledby="problems-heading">
          <SectionHeading
            id="problems-heading"
            count={problems.length}
            description="Every distinct problem the contestants reported, with what each judge decided and why."
          >
            Problems
          </SectionHeading>
          {problems.length > 0 ? (
            <ProblemList index={index} problems={problems} />
          ) : (
            <p className="m-0 rounded-xl border border-border bg-card px-4 py-6 text-center text-muted-foreground text-sm">
              No contestant reported a problem on this pull request.
            </p>
          )}
        </section>
        <section aria-labelledby="runs-heading">
          <SectionHeading
            id="runs-heading"
            count={change.runs.length}
            description="An inspector reads each agent's thread. A run that is not clean or broke the output format is voided."
          >
            Runs
          </SectionHeading>
          <RunTable index={index} runs={change.runs} />
        </section>
        {judgeRuns.length > 0 && (
          <section aria-labelledby="judge-runs-heading">
            <SectionHeading
              id="judge-runs-heading"
              count={judgeRuns.length}
              description="Tracked runtime, token usage, and cost for every adversarial judge batch on this pull request."
            >
              Judge telemetry
            </SectionHeading>
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Judge</TableHead>
                    <TableHead>Sandbox</TableHead>
                    <TableHead className="text-right">Problems</TableHead>
                    <TableHead className="text-right">Duration</TableHead>
                    <TableHead className="text-right">Tokens</TableHead>
                    <TableHead className="text-right">Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {judgeRuns.map((run) => (
                    <TableRow key={run.id}>
                      <TableCell>
                        <ContestantLabel index={index} isCompact slug={run.judge} />
                      </TableCell>
                      <TableCell className="font-mono text-muted-foreground text-xs">{run.sandbox}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCount(run.clusters)}</TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {formatDuration(run.durationMs)}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {formatCompact(run.totalTokens ?? run.outputTokens)}
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground tabular-nums">
                        {formatCost(run.costUsd)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}
