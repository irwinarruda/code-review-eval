const Terms = [
  {
    term: 'Precision',
    meaning:
      'Of every issue a contestant raised, the share the council confirmed as fix. Disputed, later, rejected and repeated issues all count against it. Low precision means noise.',
  },
  {
    term: 'Recall',
    meaning:
      'Of all the problems the council confirmed on a pull request, the share this contestant found. Low recall means misses.',
  },
  {
    term: 'F1',
    meaning: 'One number that balances precision and recall. It ranks the table.',
  },
  {
    term: 'Verdict',
    meaning:
      'Every benchmark version locks a static frontier judge council (v1: Opus 5.5 xhigh and Gemini 4 Neon xhigh). A verdict needs strictly more than half of the council. With two judges both must agree: a split is disputed, and a disputed issue is not confirmed.',
  },
  {
    term: 'Efficiency',
    meaning:
      'Every review and judge run records wall time, token breakdown (input, output, thinking, cache), and cost (CLI-reported or token-estimated) to plot the Pareto frontier.',
  },
];

export function ScoreGuide() {
  return (
    <dl className="m-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {Terms.map((item) => (
        <div key={item.term} className="grid gap-1 px-4 py-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-4">
          <dt className="font-medium text-foreground text-sm">{item.term}</dt>
          <dd className="m-0 text-pretty text-muted-foreground text-sm">{item.meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
