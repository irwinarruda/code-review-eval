import type { Metadata } from 'next';
import { BenchScreen } from '~/client/modules/bench/screens/BenchScreen';
import { isLocalMode } from '~/server/shared/http/functions/load-mode';

export const metadata: Metadata = { title: 'Bench' };
export const dynamic = 'force-dynamic';

export default function BenchPage() {
  return <BenchScreen isLocal={isLocalMode()} />;
}
