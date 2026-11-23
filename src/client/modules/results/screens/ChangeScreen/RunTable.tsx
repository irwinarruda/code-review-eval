import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { IntegrityBadge } from '~/client/shared/components/IntegrityBadge';
import { Badge } from '~/client/shared/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { formatCompact, formatCost, formatCount, formatDuration } from '~/client/shared/utils/Format';
import type { ChangeRunDTO } from '~/contracts/http/results/site';

export function RunTable({ index, runs }: { index: ContestantIndex; runs: ChangeRunDTO[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Contestant</TableHead>
            <TableHead className="text-right">Trial</TableHead>
            <TableHead className="text-right">Issues</TableHead>
            <TableHead className="text-right">Confirmed</TableHead>
            <TableHead>Integrity</TableHead>
            <TableHead className="text-right">Duration</TableHead>
            <TableHead className="text-right">Tokens</TableHead>
            <TableHead className="text-right">Cost</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => (
            <TableRow key={`${run.contestant}-${run.trial}`}>
              <TableCell className="align-top">
                <ContestantLabel index={index} slug={run.contestant} />
                {run.sandbox && (
                  <span className="mt-1 inline-block font-mono text-muted-foreground text-xs">{run.sandbox}</span>
                )}
              </TableCell>
              <TableCell className="text-right align-top tabular-nums">{run.trial}</TableCell>
              <TableCell className="text-right align-top tabular-nums">{formatCount(run.issues)}</TableCell>
              <TableCell className="text-right align-top tabular-nums">{formatCount(run.confirmed)}</TableCell>
              <TableCell className="min-w-72 max-w-md whitespace-normal align-top">
                <div className="flex flex-wrap items-center gap-1.5">
                  <IntegrityBadge integrity={run.integrity} />
                  {!run.isScored && <Badge variant="destructive">Voided, not scored</Badge>}
                </div>
                {run.integrityEvidence && (
                  <p className="mt-1 mb-0 text-pretty text-muted-foreground text-xs">{run.integrityEvidence}</p>
                )}
                {run.formatError && (
                  <p className="mt-1 mb-0 text-pretty text-destructive text-xs">Format error: {run.formatError}</p>
                )}
                {run.flags.length > 0 && (
                  <ul className="mt-1 mb-0 list-none space-y-0.5 p-0">
                    {run.flags.map((flag) => (
                      <li key={flag} className="break-all font-mono text-warning text-xs">
                        {flag}
                      </li>
                    ))}
                  </ul>
                )}
              </TableCell>
              <TableCell className="text-right align-top text-muted-foreground tabular-nums">
                {formatDuration(run.durationMs)}
              </TableCell>
              <TableCell className="text-right align-top text-muted-foreground tabular-nums">
                <span className="block">{formatCompact(run.totalTokens ?? run.outputTokens)}</span>
                {run.outputTokens !== undefined && run.totalTokens !== undefined && (
                  <span className="block text-xs">{formatCompact(run.outputTokens)} out</span>
                )}
              </TableCell>
              <TableCell className="text-right align-top text-muted-foreground tabular-nums">
                {formatCost(run.costUsd)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
