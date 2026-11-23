import type { RankedScore } from '~/client/modules/results/parsers/Leaderboard';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import {
  formatCompact,
  formatCost,
  formatCount,
  formatInterval,
  formatPercent,
  Missing,
} from '~/client/shared/utils/Format';

function RateCell({ interval, value }: { interval?: [number, number]; value?: number }) {
  const range = formatInterval(interval);

  return (
    <TableCell className="text-right tabular-nums">
      <span className="block text-foreground">{formatPercent(value)}</span>
      {range && <span className="block text-muted-foreground text-xs">{range}</span>}
    </TableCell>
  );
}

export function LeaderboardTable({ index, scores }: { index: ContestantIndex; scores: RankedScore[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 text-right">#</TableHead>
            <TableHead>Contestant</TableHead>
            <TableHead className="text-right">F1</TableHead>
            <TableHead className="text-right">Precision</TableHead>
            <TableHead className="text-right">Recall</TableHead>
            <TableHead className="text-right">Issues</TableHead>
            <TableHead className="text-right">Confirmed</TableHead>
            <TableHead className="text-right">Later</TableHead>
            <TableHead className="text-right">Rejected</TableHead>
            <TableHead className="text-right">Unsure</TableHead>
            <TableHead className="text-right">Runs</TableHead>
            <TableHead className="text-right">Min / run</TableHead>
            <TableHead className="text-right">Tokens / run</TableHead>
            <TableHead className="text-right">Cost / run</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {scores.map((score) => (
            <TableRow key={score.contestant}>
              <TableCell className="text-right text-muted-foreground tabular-nums">{score.rank ?? Missing}</TableCell>
              <TableCell className="max-w-48 sm:max-w-none">
                <ContestantLabel index={index} slug={score.contestant} withHarness />
              </TableCell>
              <TableCell className="text-right font-semibold text-base text-foreground tabular-nums">
                {formatPercent(score.f1)}
              </TableCell>
              <RateCell interval={score.precisionInterval} value={score.precision} />
              <RateCell interval={score.recallInterval} value={score.recall} />
              <TableCell className="text-right tabular-nums">{formatCount(score.issues)}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCount(score.confirmed)}</TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCount(score.later)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCount(score.rejected)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCount(score.unsure)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">{formatCount(score.runs)}</TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {score.minutesPerRun === undefined ? Missing : score.minutesPerRun.toFixed(1)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCompact(score.totalTokensPerRun ?? score.outputTokensPerRun)}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCost(score.costUsdPerRun)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
