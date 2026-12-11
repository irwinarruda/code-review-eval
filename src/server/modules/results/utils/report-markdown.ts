import type { SiteResponseDTO } from '~/contracts/http/results/site';

function percent(value?: number) {
  return value === undefined ? '—' : `${Math.round(value * 100)}%`;
}

function withInterval(value?: number, interval?: [number, number]) {
  return interval ? `${percent(value)} (${percent(interval[0])}–${percent(interval[1])})` : percent(value);
}

function minutes(value?: number) {
  return value === undefined ? '—' : `${value.toFixed(1)}m`;
}

function tokens(value?: number) {
  if (value === undefined) {
    return '—';
  }
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(Math.round(value));
}

function dollars(value?: number) {
  return value === undefined ? '—' : `$${value.toFixed(2)}`;
}

function table(header: string[], rows: (string | number)[][]) {
  return [header, header.map(() => '---'), ...rows].map((row) => `| ${row.join(' | ')} |`).join('\n');
}

export function reportMarkdown(site: SiteResponseDTO) {
  const voided = site.changes.flatMap((change) =>
    change.runs
      .filter((run) => !run.isScored)
      .map(
        (run) =>
          `- ${change.id} ${run.contestant} trial ${run.trial}: ${[run.integrityEvidence, ...run.flags, run.formatError].filter(Boolean).join('; ')}`
      )
  );
  const versionLabel = site.benchmarkVersion ? `Benchmark ${site.benchmarkVersion} · ` : '';
  return `${[
    '# Code review eval',
    `${versionLabel}${site.scores.reduce((max, row) => Math.max(max, row.changes), 0)} changes, ${site.problems} distinct problems judged by ${site.council.join(', ')}.`,
    '## Scores',
    'Precision is the share of every Issue a contestant raised that the council confirmed (`fix`): disputed, later, rejected and repeated Issues all count against it. Disputed means the council reached no verdict, which on a two-judge council is any split. Recall is the share of all confirmed problems, found by any contestant on the same change, that this contestant found. The ranges are 95% bootstrap intervals over changes, shown once there are at least two.',
    table(
      [
        'Contestant',
        'Changes',
        'Runs',
        'Issues',
        'Confirmed',
        'Precision',
        'Recall',
        'F1',
        'Later',
        'Rejected',
        'Disputed',
        'Min/run',
        'Tokens/run',
        'Cost/run',
      ],
      site.scores.map((row) => [
        row.contestant,
        row.changes,
        row.runs,
        row.issues,
        row.confirmed,
        withInterval(row.precision, row.precisionInterval),
        withInterval(row.recall, row.recallInterval),
        percent(row.f1),
        row.later,
        row.rejected,
        row.unsure,
        minutes(row.minutesPerRun),
        tokens(row.totalTokensPerRun ?? row.outputTokensPerRun),
        dollars(row.costUsdPerRun),
      ])
    ),
    '## Council',
    `All judges agreed on ${percent(site.unanimous)} of the problems. The table shows how often each judge said \`fix\`, overall and on each contestant's findings. A judge that is kinder to its own provider shows up here.`,
    table(
      ['Findings from', ...site.council],
      [
        ['all contestants', ...site.judges.map((judge) => percent(judge.fixRate))],
        ...site.scores.map((row) => [
          row.contestant,
          ...site.judges.map((judge) =>
            percent(judge.byContestant.find((entry) => entry.contestant === row.contestant)?.fixRate)
          ),
        ]),
      ]
    ),
    '## Voided runs',
    voided.length === 0 ? 'None.' : voided.join('\n'),
  ].join('\n\n')}\n`;
}
