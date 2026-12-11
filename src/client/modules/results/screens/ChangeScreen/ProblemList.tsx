import { VerdictBadge } from '~/client/modules/results/components/VerdictBadge';
import { councilVerdict } from '~/client/modules/results/parsers/Problems';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Badge } from '~/client/shared/components/ui/badge';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import type { ProblemDTO } from '~/contracts/http/results/site';

export function ProblemList({ index, problems }: { index: ContestantIndex; problems: ProblemDTO[] }) {
  return (
    <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-card p-0">
      {problems.map((problem) => (
        <li key={problem.id} className="min-w-0 px-4 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <VerdictBadge verdict={councilVerdict(problem)} />
            <Badge variant="outline" className="text-muted-foreground">
              {problem.severity}
            </Badge>
            <code className="min-w-0 break-all font-mono text-muted-foreground text-xs">{problem.where}</code>
          </div>
          <h3 className="mt-2 mb-0 text-pretty font-medium text-base text-foreground">{problem.title}</h3>
          <p className="mt-1 mb-0 max-w-3xl text-pretty text-muted-foreground text-sm">{problem.scenario}</p>
          <p className="mt-1 mb-0 max-w-3xl text-pretty text-muted-foreground text-sm">{problem.why}</p>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-muted-foreground text-xs">Found by</span>
            {problem.foundBy.map((slug) => (
              <span
                key={slug}
                className="inline-flex h-7 max-w-full items-center rounded-md border border-border bg-input/30 pr-1.5 pl-1 text-xs"
              >
                <ContestantLabel index={index} isCompact slug={slug} />
              </span>
            ))}
            {problem.foundBy.length === 0 && <span className="text-muted-foreground text-xs">nobody</span>}
          </div>
          {problem.votes.length > 0 && (
            <ul className="mt-3 mb-0 list-none space-y-2 border-border border-l-2 p-0 pl-3">
              {problem.votes.map((vote) => (
                <li key={vote.judge} className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ContestantLabel className="text-sm" index={index} isCompact slug={vote.judge} />
                    <VerdictBadge verdict={vote.verdict} />
                  </div>
                  <p className="mt-1 mb-0 max-w-3xl text-pretty text-muted-foreground text-sm">{vote.evidence}</p>
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}
