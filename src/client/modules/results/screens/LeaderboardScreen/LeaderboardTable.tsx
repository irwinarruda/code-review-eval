import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { issueOutcomeScale, issueOutcomes } from '~/client/modules/results/parsers/IssueOutcomes';
import { isHigherBetter, type RankedScore, RankMetric } from '~/client/modules/results/parsers/Leaderboard';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { cn } from '~/client/shared/components/ui/lib/utils';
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
import { IssueOutcomeBar, IssueOutcomeLegend } from './IssueOutcomeBar';

const Ranked = 'font-semibold text-base text-foreground';
const Quiet = 'text-right text-muted-foreground tabular-nums';

function RateCell({ interval, isRanked, value }: { interval?: [number, number]; isRanked: boolean; value?: number }) {
  const range = formatInterval(interval);

  return (
    <TableCell className="text-right tabular-nums">
      <span className={cn('block text-foreground', isRanked && Ranked)}>{formatPercent(value)}</span>
      {range && <span className="block text-muted-foreground text-xs">{range}</span>}
    </TableCell>
  );
}

function RankHead({
  children,
  metric,
  onRank,
  ranked,
}: {
  children: ReactNode;
  metric: RankMetric;
  onRank: (metric: RankMetric) => void;
  ranked: RankMetric;
}) {
  const isRanked = metric === ranked;
  const isDescending = isHigherBetter(metric);
  const Arrow = isDescending ? ArrowDown : ArrowUp;

  return (
    <TableHead aria-sort={isRanked ? (isDescending ? 'descending' : 'ascending') : undefined} className="text-right">
      <button
        type="button"
        onClick={() => onRank(metric)}
        className={cn(
          'group relative inline-flex h-10 cursor-pointer items-center rounded-sm font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 pointer-fine:h-7',
          isRanked && 'text-foreground'
        )}
      >
        <Arrow
          aria-hidden="true"
          className={cn(
            'absolute right-full mr-0.5 size-3 transition-opacity',
            isRanked ? 'text-brand-text' : 'opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60'
          )}
        />
        {children}
      </button>
    </TableHead>
  );
}

export function LeaderboardTable({
  index,
  metric,
  onRank,
  scores,
}: {
  index: ContestantIndex;
  metric: RankMetric;
  onRank: (metric: RankMetric) => void;
  scores: RankedScore[];
}) {
  const scale = issueOutcomeScale(scores);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <IssueOutcomeLegend />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10 text-right">#</TableHead>
            <TableHead>Contestant</TableHead>
            <RankHead metric={RankMetric.F1} onRank={onRank} ranked={metric}>
              F1
            </RankHead>
            <RankHead metric={RankMetric.Precision} onRank={onRank} ranked={metric}>
              Precision
            </RankHead>
            <RankHead metric={RankMetric.Recall} onRank={onRank} ranked={metric}>
              Recall
            </RankHead>
            <TableHead className="text-right">Issues</TableHead>
            <TableHead>Council outcome</TableHead>
            <TableHead className="text-right">Runs</TableHead>
            <RankHead metric={RankMetric.Time} onRank={onRank} ranked={metric}>
              Min / run
            </RankHead>
            <RankHead metric={RankMetric.Tokens} onRank={onRank} ranked={metric}>
              Tokens / run
            </RankHead>
            <RankHead metric={RankMetric.Cost} onRank={onRank} ranked={metric}>
              Cost / run
            </RankHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {scores.map((score) => (
            <TableRow key={score.contestant}>
              <TableCell className="text-right text-muted-foreground tabular-nums">{score.rank ?? Missing}</TableCell>
              <TableCell className="max-w-48 sm:max-w-none">
                <ContestantLabel index={index} slug={score.contestant} withHarness />
              </TableCell>
              <RateCell isRanked={metric === RankMetric.F1} value={score.f1} />
              <RateCell
                interval={score.precisionInterval}
                isRanked={metric === RankMetric.Precision}
                value={score.precision}
              />
              <RateCell interval={score.recallInterval} isRanked={metric === RankMetric.Recall} value={score.recall} />
              <TableCell className="text-right tabular-nums">{formatCount(score.issues)}</TableCell>
              <TableCell>
                <IssueOutcomeBar outcomes={issueOutcomes(score)} scale={scale} />
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">{formatCount(score.runs)}</TableCell>
              <TableCell className={cn(Quiet, metric === RankMetric.Time && Ranked)}>
                {score.minutesPerRun === undefined ? Missing : score.minutesPerRun.toFixed(1)}
              </TableCell>
              <TableCell className={cn(Quiet, metric === RankMetric.Tokens && Ranked)}>
                {formatCompact(score.totalTokensPerRun ?? score.outputTokensPerRun)}
              </TableCell>
              <TableCell className={cn(Quiet, metric === RankMetric.Cost && Ranked)}>
                {formatCost(score.costUsdPerRun)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
