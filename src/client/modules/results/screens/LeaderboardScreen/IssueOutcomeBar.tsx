import {
  IssueOutcome,
  IssueOutcomeOrder,
  type IssueOutcomes,
  issueOutcomeSummary,
} from '~/client/modules/results/parsers/IssueOutcomes';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/client/shared/components/ui/tooltip';
import { formatCount } from '~/client/shared/utils/Format';

const OutcomeFills: Record<IssueOutcome, string> = {
  [IssueOutcome.Confirmed]: 'var(--success)',
  [IssueOutcome.Disputed]: 'repeating-linear-gradient(135deg, var(--warning) 0 2px, transparent 2px 4px)',
  [IssueOutcome.Later]: 'var(--info)',
  [IssueOutcome.Rejected]: 'repeating-linear-gradient(45deg, var(--destructive) 0 2px, transparent 2px 4px)',
  [IssueOutcome.Repeated]: 'var(--muted-foreground)',
};

const OutcomeMeanings: Record<IssueOutcome, string> = {
  [IssueOutcome.Confirmed]: 'Confirmed',
  [IssueOutcome.Disputed]: 'Disputed, the judges split',
  [IssueOutcome.Later]: 'Later, true but not for this change',
  [IssueOutcome.Rejected]: 'Rejected',
  [IssueOutcome.Repeated]: 'Repeated, same problem twice',
};

function share(value: number, scale: number) {
  return `${(value / scale) * 100}%`;
}

export function IssueOutcomeLegend() {
  return (
    <ul className="m-0 flex list-none flex-wrap items-center gap-x-4 gap-y-1 border-border border-b px-4 py-2.5 text-muted-foreground text-xs">
      {IssueOutcomeOrder.map((outcome) => (
        <li key={outcome} className="flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2.5 w-4 rounded-[2px]" style={{ background: OutcomeFills[outcome] }} />
          {OutcomeMeanings[outcome]}
        </li>
      ))}
      <li className="flex items-center gap-1.5">
        <span aria-hidden="true" className="h-3.5 w-0.5 bg-foreground" />
        Confirmed problems there were to find
      </li>
    </ul>
  );
}

export function IssueOutcomeBar({ outcomes, scale }: { outcomes: IssueOutcomes; scale: number }) {
  const summary = issueOutcomeSummary(outcomes);
  const confirmed = outcomes.segments.find((segment) => segment.outcome === IssueOutcome.Confirmed)?.count ?? 0;
  let offset = 0;
  const segments = outcomes.segments.map((segment) => {
    const left = offset;
    offset += segment.perRun;
    return { ...segment, left };
  });

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`${formatCount(outcomes.issues)} issues: ${summary}. ${formatCount(outcomes.findable)} confirmed problems to find.`}
        className="block w-36 cursor-default rounded-sm text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span className="relative my-1 block h-2.5 rounded-[2px] bg-muted">
          {segments.map((segment) => (
            <span
              key={segment.outcome}
              className="absolute inset-y-0 min-w-0.5 rounded-[2px]"
              style={{
                left: share(segment.left, scale),
                width: `calc(${share(segment.perRun, scale)} - 2px)`,
                background: OutcomeFills[segment.outcome],
              }}
            />
          ))}
          {outcomes.findable > 0 && (
            <span
              className="absolute -inset-y-1 w-0.5 -translate-x-1/2 bg-foreground outline outline-1 outline-card"
              style={{ left: share(outcomes.findablePerRun, scale) }}
            />
          )}
        </span>
        <span className="block whitespace-normal text-muted-foreground text-xs">{summary || 'No issues raised'}</span>
      </TooltipTrigger>
      <TooltipContent className="flex-col items-start gap-0.5">
        <span>
          Precision: {formatCount(confirmed)} confirmed ÷ {formatCount(outcomes.issues)} raised
        </span>
        <span>
          Recall: {formatCount(confirmed)} confirmed ÷ {formatCount(outcomes.findable)} to find
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
