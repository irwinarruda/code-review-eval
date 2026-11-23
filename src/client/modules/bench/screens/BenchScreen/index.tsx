'use client';

import { LocalOnlyNotice } from '~/client/modules/bench/components/LocalOnlyNotice';
import { AppPath, AppShell } from '~/client/shared/components/terminal/AppShell';
import { TerminalPageHeader } from '~/client/shared/components/terminal/TerminalPageHeader';
import { BenchBoard } from './BenchBoard';

export function BenchScreen({ isLocal }: { isLocal: boolean }) {
  return (
    <AppShell activePath={AppPath.Bench} isLocal={isLocal}>
      <TerminalPageHeader
        heading="Bench"
        subtitle="Pick pull requests and contestants, start the review runs on this machine and watch them finish."
      />
      {isLocal ? <BenchBoard /> : <LocalOnlyNotice />}
    </AppShell>
  );
}
