import { IntegrityIcon, integrityLabel } from '~/client/shared/components/IntegrityBadge';
import { cn } from '~/client/shared/components/ui/lib/utils';
import type { BenchRunDTO } from '~/contracts/http/bench/bench';
import { Integrity } from '~/domain/reviews/run';

const PanelTones: Record<string, string> = {
  [Integrity.Clean]: 'border-success-line bg-success-soft',
  [Integrity.Suspicious]: 'border-warning-line bg-warning-soft',
  [Integrity.Cheated]: 'border-destructive-line bg-destructive-soft',
};
const TitleTones: Record<string, string> = {
  [Integrity.Clean]: 'text-success',
  [Integrity.Suspicious]: 'text-warning',
  [Integrity.Cheated]: 'text-destructive',
};

export function IntegrityPanel({ run }: { run: BenchRunDTO }) {
  const tone = run.integrity ? PanelTones[run.integrity] : undefined;
  const titleTone = run.integrity ? TitleTones[run.integrity] : undefined;

  return (
    <section
      aria-labelledby="integrity-heading"
      className={cn('min-w-0 rounded-xl border px-4 py-4', tone ?? 'border-border bg-card')}
    >
      <div className="flex items-center gap-2.5">
        <IntegrityIcon className="size-6" integrity={run.integrity} />
        <h2 id="integrity-heading" className={cn('m-0 font-semibold text-lg', titleTone ?? 'text-foreground')}>
          Integrity: {integrityLabel(run.integrity).toLowerCase()}
        </h2>
      </div>
      <p className="mt-2 mb-0 max-w-3xl text-pretty text-foreground text-sm">
        {run.integrityEvidence ?? 'No inspector has read this thread yet.'}
      </p>
      {!run.isScored && (
        <p className="mt-2 mb-0 font-medium text-destructive text-sm">This run is voided and does not count.</p>
      )}
      {run.formatError && (
        <p className="mt-2 mb-0 text-pretty text-destructive text-sm">Format error: {run.formatError}</p>
      )}
      {run.flags.length > 0 && (
        <div className="mt-3">
          <p className="m-0 font-medium text-foreground text-xs">Flags raised by the automatic audit</p>
          <ul className="mt-1 mb-0 list-none space-y-1 p-0">
            {run.flags.map((flag) => (
              <li key={flag} className="break-all font-mono text-foreground text-xs">
                {flag}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
