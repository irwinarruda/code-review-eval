import { VerdictBadge } from '~/client/modules/results/components/VerdictBadge';
import type { RankedScore } from '~/client/modules/results/parsers/Leaderboard';
import { Disputed, type VotePattern } from '~/client/modules/results/parsers/Problems';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Badge } from '~/client/shared/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '~/client/shared/components/ui/table';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { formatCompact, formatCost, formatCount, formatDuration, formatPercent } from '~/client/shared/utils/Format';
import type { JudgeDTO } from '~/contracts/http/results/site';

export function CouncilPanel({
  benchmarkVersion,
  council,
  index,
  judges,
  patterns,
  problems,
  scores,
  unanimous,
}: {
  benchmarkVersion?: string;
  council: string[];
  index: ContestantIndex;
  judges: JudgeDTO[];
  patterns: VotePattern[];
  problems: number;
  scores: RankedScore[];
  unanimous?: number;
}) {
  const hasTelemetry = judges.some(
    (judge) => judge.durationMs !== undefined || judge.totalTokens !== undefined || judge.costUsd !== undefined
  );
  const disputed = patterns
    .filter((pattern) => pattern.verdict === Disputed)
    .reduce((sum, pattern) => sum + pattern.problems, 0);

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-border border-b px-4 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          {benchmarkVersion && <Badge variant="secondary">Standard {benchmarkVersion}</Badge>}
          <span className="mr-1 text-muted-foreground text-sm">Judges</span>
          {council.map((judge) => (
            <Badge key={judge} variant="outline">
              <ContestantLabel index={index} isCompact slug={judge} />
            </Badge>
          ))}
        </div>
        {unanimous !== undefined && (
          <p className="m-0 text-muted-foreground text-sm">
            <span className="font-semibold text-foreground">{formatPercent(unanimous, 0)}</span> unanimous across{' '}
            {problems} problems
            {disputed > 0 && (
              <>
                , <span className="font-semibold text-foreground">{formatCount(disputed)}</span> disputed
              </>
            )}
          </p>
        )}
      </div>
      {patterns.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              {council.map((judge) => (
                <TableHead key={judge}>
                  <ContestantLabel index={index} isCompact slug={judge} />
                </TableHead>
              ))}
              <TableHead>Council verdict</TableHead>
              <TableHead className="text-right">Problems</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {patterns.map((pattern) => (
              <TableRow key={pattern.votes.join('/')}>
                {pattern.votes.map((vote, position) => (
                  <TableCell key={council[position]}>
                    <VerdictBadge verdict={vote} />
                  </TableCell>
                ))}
                <TableCell>
                  <VerdictBadge verdict={pattern.verdict} />
                </TableCell>
                <TableCell className="text-right font-medium text-foreground tabular-nums">
                  {formatCount(pattern.problems)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {judges.length > 0 && (
        <Table className="border-border border-t">
          <TableHeader>
            <TableRow>
              <TableHead>Confirm rate on findings from</TableHead>
              {judges.map((judge) => (
                <TableHead key={judge.judge} className="text-right">
                  <ContestantLabel className="justify-end" index={index} isCompact slug={judge.judge} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium text-foreground">All contestants</TableCell>
              {judges.map((judge) => (
                <TableCell key={judge.judge} className="text-right font-medium text-foreground tabular-nums">
                  {formatPercent(judge.fixRate, 0)}
                </TableCell>
              ))}
            </TableRow>
            {scores.map((score) => (
              <TableRow key={score.contestant}>
                <TableCell className="max-w-48 sm:max-w-none">
                  <ContestantLabel index={index} slug={score.contestant} />
                </TableCell>
                {judges.map((judge) => (
                  <TableCell key={judge.judge} className="text-right text-muted-foreground tabular-nums">
                    {formatPercent(judge.byContestant.find((item) => item.contestant === score.contestant)?.fixRate, 0)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {hasTelemetry && (
              <>
                <TableRow className="border-border border-t">
                  <TableCell className="text-muted-foreground">Judge runtime (total)</TableCell>
                  {judges.map((judge) => (
                    <TableCell key={judge.judge} className="text-right text-muted-foreground tabular-nums">
                      {formatDuration(judge.durationMs)}
                    </TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  <TableCell className="text-muted-foreground">Judge tokens (total)</TableCell>
                  {judges.map((judge) => (
                    <TableCell key={judge.judge} className="text-right text-muted-foreground tabular-nums">
                      {formatCompact(judge.totalTokens ?? judge.outputTokens)}
                    </TableCell>
                  ))}
                </TableRow>
                <TableRow>
                  <TableCell className="text-muted-foreground">Judge cost (total)</TableCell>
                  {judges.map((judge) => (
                    <TableCell key={judge.judge} className="text-right text-muted-foreground tabular-nums">
                      {formatCost(judge.costUsd)}
                    </TableCell>
                  ))}
                </TableRow>
              </>
            )}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
