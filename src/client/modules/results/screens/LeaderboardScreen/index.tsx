import { AppPath, AppShell } from '~/client/shared/components/terminal/AppShell';
import type { SiteResponseDTO } from '~/contracts/http/results/site';
import { LeaderboardContent } from './LeaderboardContent';

export function LeaderboardScreen({ isLocal, site }: { isLocal: boolean; site: SiteResponseDTO }) {
  return (
    <AppShell activePath={AppPath.Results} isLocal={isLocal}>
      <LeaderboardContent site={site} />
    </AppShell>
  );
}
