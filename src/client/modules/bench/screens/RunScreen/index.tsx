'use client';

import { LocalOnlyNotice } from '~/client/modules/bench/components/LocalOnlyNotice';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { AppPath, AppShell } from '~/client/shared/components/terminal/AppShell';
import { TerminalPageHeader } from '~/client/shared/components/terminal/TerminalPageHeader';
import { useApp } from '~/client/shared/stores/app';
import { contestantName, indexContestants } from '~/client/shared/utils/Contestant';
import { RunView } from './RunView';

export function RunScreen({
  contestant,
  isLocal,
  pr,
  trial,
}: {
  contestant: string;
  isLocal: boolean;
  pr: string;
  trial: number;
}) {
  const contestants = useApp((state) => state.benchContestants);
  const index = indexContestants(contestants);
  const heading = contestantName(contestant, index);

  return (
    <AppShell activePath={AppPath.Bench} isLocal={isLocal}>
      <TerminalPageHeader
        backLink={isLocal ? { href: AppPath.Bench, label: 'Bench' } : undefined}
        heading={isLocal ? heading : 'Run'}
        subtitle={
          isLocal && (
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <ContestantLabel index={index} slug={contestant} withHarness />
              <span>
                {pr} · trial {trial}
              </span>
            </span>
          )
        }
      />
      {isLocal ? <RunView contestant={contestant} pr={pr} trial={trial} /> : <LocalOnlyNotice />}
    </AppShell>
  );
}
