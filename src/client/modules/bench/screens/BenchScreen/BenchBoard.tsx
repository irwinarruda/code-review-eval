import { AlertCircle } from 'lucide-react';
import { useEffect } from 'react';
import { BenchErrorCode } from '~/client/modules/bench/app/services/BenchService';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Skeleton } from '~/client/shared/components/ui/skeleton';
import { clientErrorMessage } from '~/client/shared/error/ApiError';
import { useApp } from '~/client/shared/stores/app';
import { ContestantPicker } from './ContestantPicker';
import { JobList } from './JobList';
import { PullRequestPanel } from './PullRequestPanel';
import { PullRequestQueuePanel } from './PullRequestQueuePanel';
import { RunMatrixPanel } from './RunMatrixPanel';
import { StartPanel } from './StartPanel';

const BenchErrorMessages: Record<BenchErrorCode, string> = {
  [BenchErrorCode.Loading]: 'Could not load the bench. Is the local server still running?',
  [BenchErrorCode.Starting]: 'Could not start the run.',
  [BenchErrorCode.Stopping]: 'Could not stop the running job.',
  [BenchErrorCode.Deleting]: 'Could not delete the run.',
  [BenchErrorCode.Adding]: 'Could not add the pull request.',
};
const LoadingPanels = ['pull-requests', 'contestants'];

export function BenchBoard() {
  const isBenchLoaded = useApp((state) => state.isBenchLoaded);
  const isBenchBootstrapping = useApp((state) => state.isBenchBootstrapping);
  const benchError = useApp((state) => state.benchError);
  const bootstrapBench = useApp((state) => state.bootstrapBench);
  const stopBenchPolling = useApp((state) => state.stopBenchPolling);
  const benchErrorMessage = clientErrorMessage(benchError, BenchErrorMessages);

  useEffect(() => {
    void bootstrapBench();
    return stopBenchPolling;
  }, []);

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {benchErrorMessage && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{benchErrorMessage}</AlertDescription>
        </Alert>
      )}
      {isBenchBootstrapping && !isBenchLoaded && (
        <div aria-busy="true" className="grid gap-6 lg:grid-cols-2" role="status">
          <span className="sr-only">Loading the bench</span>
          {LoadingPanels.map((panel) => (
            <Skeleton key={panel} className="h-64 w-full rounded-xl border border-border bg-muted/50" />
          ))}
        </div>
      )}
      {isBenchLoaded && (
        <>
          <div className="grid min-w-0 items-start gap-6 lg:grid-cols-2">
            <PullRequestPanel />
            <ContestantPicker />
          </div>
          <StartPanel />
          <PullRequestQueuePanel />
          <JobList />
          <RunMatrixPanel />
        </>
      )}
    </div>
  );
}
