import type { Metadata } from 'next';
import { RunScreen } from '~/client/modules/bench/screens/RunScreen';
import { isLocalMode } from '~/server/shared/http/functions/load-mode';

type RunPageProps = {
  params: Promise<{ pr: string; contestant: string; trial: string }>;
};

export const metadata: Metadata = { title: 'Run' };

export default async function RunPage({ params }: RunPageProps) {
  const { pr, contestant, trial } = await params;
  return (
    <RunScreen
      contestant={decodeURIComponent(contestant)}
      isLocal={isLocalMode()}
      pr={decodeURIComponent(pr)}
      trial={Number(trial)}
    />
  );
}
