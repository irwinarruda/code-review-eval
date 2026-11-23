import {
  formatCompact,
  formatCost,
  formatCount,
  formatDuration,
  formatLocalMinute,
} from '~/client/shared/utils/Format';
import type { BenchRunDTO } from '~/contracts/http/bench/bench';

export function RunFacts({ run }: { run: BenchRunDTO }) {
  const facts = [
    { label: 'Duration', value: formatDuration(run.durationMs) },
    { label: 'Output tokens', value: formatCompact(run.outputTokens) },
    { label: 'Cost', value: formatCost(run.costUsd) },
    { label: 'Issues reported', value: formatCount(run.issues) },
    { label: 'Confirmed', value: formatCount(run.confirmed) },
    { label: 'Started', value: formatLocalMinute(run.startedAt) },
  ];

  return (
    <dl className="m-0 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-6">
      {facts.map((fact) => (
        <div key={fact.label} className="bg-card px-4 py-3">
          <dt className="text-muted-foreground text-xs">{fact.label}</dt>
          <dd className="m-0 mt-0.5 font-semibold text-base text-foreground">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}
