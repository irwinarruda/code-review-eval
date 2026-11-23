import { ChevronRight, Wrench } from 'lucide-react';
import type { StepDTO } from '~/contracts/http/bench/bench';
import { StepKind } from '~/domain/reviews/thread';
import { Markdown } from './Markdown';

function StepBlock({ label, text }: { label: string; text: string }) {
  return (
    <div className="min-w-0">
      <p className="m-0 mb-1 text-muted-foreground text-xs">{label}</p>
      <pre className="m-0 max-h-96 overflow-auto whitespace-pre rounded-lg border border-border bg-code p-3 font-mono text-foreground text-xs leading-relaxed">
        {text}
      </pre>
    </div>
  );
}

export function ThreadStep({ step }: { step: StepDTO }) {
  if (step.kind !== StepKind.Tool) {
    return <div className="min-w-0 px-4 py-3">{step.text && <Markdown>{step.text}</Markdown>}</div>;
  }
  const summary = step.input?.split('\n')[0];

  return (
    <details className="group min-w-0">
      <summary className="grid min-h-11 cursor-pointer list-none grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2 px-4 py-2 outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset pointer-fine:min-h-9 [&::-webkit-details-marker]:hidden">
        <Wrench className="size-3.5 text-muted-foreground" aria-hidden="true" />
        <span className="font-medium font-mono text-foreground text-xs">{step.tool ?? 'tool'}</span>
        <span className="truncate font-mono text-muted-foreground text-xs">{summary}</span>
        <ChevronRight
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
        />
      </summary>
      <div className="grid min-w-0 gap-3 px-4 pt-1 pb-4">
        <StepBlock label="Input" text={step.input ?? ''} />
        <StepBlock label="Output" text={step.output ? step.output : '(no output)'} />
      </div>
    </details>
  );
}
