import { LeaderboardScreen } from '~/client/modules/results/screens/LeaderboardScreen';
import { isLocalMode } from '~/server/shared/http/functions/load-mode';
import { loadSite } from '~/server/shared/http/functions/load-site';

export default function LeaderboardPage() {
  return <LeaderboardScreen isLocal={isLocalMode()} site={loadSite()} />;
}
