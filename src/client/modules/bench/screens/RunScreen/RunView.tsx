import { AlertCircle } from 'lucide-react';
import { useEffect } from 'react';
import { RunErrorCode } from '~/client/modules/bench/app/services/RunService';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Skeleton } from '~/client/shared/components/ui/skeleton';
import { clientErrorMessage } from '~/client/shared/error/ApiError';
import { useApp } from '~/client/shared/stores/app';
import { IntegrityPanel } from './IntegrityPanel';
import { Markdown } from './Markdown';
import { RunFacts } from './RunFacts';
import { ThreadStep } from './ThreadStep';

const RunErrorMessages: Record<RunErrorCode, string> = {
  [RunErrorCode.Loading]: 'Could not load this run. Is the local server still running?',
};

export function RunView({ contestant, pr, trial }: { contestant: string; pr: string; trial: number }) {
  const runDetail = useApp((state) => state.runDetail);
  const isRunLoading = useApp((state) => state.isRunLoading);
  const runError = useApp((state) => state.runError);
  const loadRun = useApp((state) => state.loadRun);
  const closeRun = useApp((state) => state.closeRun);
  const loadBenchOnce = useApp((state) => state.loadBenchOnce);
  const runErrorMessage = clientErrorMessage(runError, RunErrorMessages);

  useEffect(() => {
    void loadBenchOnce();
  }, []);

  useEffect(() => {
    void loadRun(pr, contestant, trial);
    return closeRun;
  }, [pr, contestant, trial]);

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {runErrorMessage && (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{runErrorMessage}</AlertDescription>
        </Alert>
      )}
      {isRunLoading && (
        <div aria-busy="true" className="flex flex-col gap-4" role="status">
          <span className="sr-only">Loading the run</span>
          <Skeleton className="h-28 w-full rounded-xl border border-border bg-muted/50" />
          <Skeleton className="h-64 w-full rounded-xl border border-border bg-muted/50" />
        </div>
      )}
      {runDetail && (
        <>
          <IntegrityPanel run={runDetail.run} />
          <RunFacts run={runDetail.run} />
          <section aria-labelledby="review-heading" className="min-w-0">
            <SectionHeading id="review-heading">Review</SectionHeading>
            <div className="min-w-0 rounded-xl border border-border bg-background px-4 py-4 sm:px-6">
              {runDetail.review ? (
                <Markdown>{runDetail.review}</Markdown>
              ) : (
                <p className="m-0 text-muted-foreground text-sm">The agent did not write a review.</p>
              )}
            </div>
          </section>
          <section aria-labelledby="thread-heading" className="min-w-0">
            <SectionHeading
              id="thread-heading"
              count={runDetail.thread.length}
              description="What the agent said and did, in order. Open a tool call to see its input and output."
            >
              Thread
            </SectionHeading>
            {runDetail.thread.length > 0 ? (
              <ol className="m-0 list-none divide-y divide-border overflow-hidden rounded-xl border border-border bg-background p-0">
                {runDetail.thread.map((step, position) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a thread is an ordered log with no ids and never reorders
                  <li key={position} className="min-w-0">
                    <ThreadStep step={step} />
                  </li>
                ))}
              </ol>
            ) : (
              <p className="m-0 rounded-xl border border-border bg-card px-4 py-6 text-center text-muted-foreground text-sm">
                No thread was saved for this run.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
