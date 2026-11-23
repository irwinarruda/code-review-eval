import { MonitorOff } from 'lucide-react';
import { ListEmptyState } from '~/client/shared/components/ListEmptyState';

export function LocalOnlyNotice() {
  return (
    <ListEmptyState
      className="rounded-xl border border-border border-solid bg-card"
      description={
        <>
          The bench starts coding agents and reads their threads from this computer's disk, so it is switched off on the
          public site. Run <code className="font-mono text-foreground">bun run dev</code> in the repository to use it.
        </>
      }
      icon={MonitorOff}
      title="This page only works on the owner's machine"
    />
  );
}
