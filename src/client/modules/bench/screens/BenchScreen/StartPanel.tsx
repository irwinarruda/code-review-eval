import { AlertCircle, LoaderCircle, Play } from 'lucide-react';
import { BenchErrorCode, MaxTrials } from '~/client/modules/bench/app/services/BenchService';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Button } from '~/client/shared/components/ui/button';
import { Label } from '~/client/shared/components/ui/label';
import { NativeSelect, NativeSelectOption } from '~/client/shared/components/ui/native-select';
import { clientErrorMessage } from '~/client/shared/error/ApiError';
import { useApp } from '~/client/shared/stores/app';
import { indexContestants } from '~/client/shared/utils/Contestant';
import { SelectedContestants } from './SelectedContestants';

const JobErrorMessages: Record<BenchErrorCode, string> = {
  [BenchErrorCode.Loading]: 'Could not load the bench.',
  [BenchErrorCode.Starting]: 'Could not start the run. Check the terminal running the local server.',
  [BenchErrorCode.Adding]: 'Could not add the pull request.',
};
const TrialOptions = Array.from({ length: MaxTrials }, (_, index) => index + 1);

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function StartPanel() {
  const pullRequestCount = useApp((state) => state.selectedPullRequestIds.length);
  const contestantCount = useApp((state) => state.selectedContestantSlugs.length);
  const jobTrials = useApp((state) => state.jobTrials);
  const runsRequested = useApp((state) => state.runsRequested);
  const runsToStart = useApp((state) => state.runsToStart);
  const runsToSkip = useApp((state) => state.runsToSkip);
  const canStartJob = useApp((state) => state.canStartJob);
  const isJobStarting = useApp((state) => state.isJobStarting);
  const jobError = useApp((state) => state.jobError);
  const council = useApp((state) => state.benchCouncil);
  const inspector = useApp((state) => state.benchInspector);
  const agents = useApp((state) => state.benchAgents);
  const index = indexContestants(agents);
  const chooseTrials = useApp((state) => state.chooseTrials);
  const startJob = useApp((state) => state.startJob);
  const jobErrorMessage = clientErrorMessage(jobError, JobErrorMessages);
  const hasSelection = runsRequested > 0;

  async function onJobStart() {
    await startJob();
  }

  return (
    <section aria-labelledby="start-heading" className="min-w-0 rounded-xl border border-border bg-card px-4 py-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 id="start-heading" className="m-0 font-medium text-muted-foreground text-sm">
            Review runs to start
          </h2>
          <p className="m-0 font-semibold text-4xl text-foreground leading-tight">{runsToStart}</p>
          {hasSelection ? (
            <p className="m-0 text-pretty text-muted-foreground text-sm">
              {plural(pullRequestCount, 'pull request')} × {plural(contestantCount, 'contestant')} ×{' '}
              {plural(jobTrials, 'trial')} = {runsRequested}
              {runsToSkip > 0 && `, minus ${runsToSkip} that already exist and are skipped`}.
            </p>
          ) : (
            <p className="m-0 text-pretty text-muted-foreground text-sm">
              Select at least one pull request and one contestant.
            </p>
          )}
        </div>
        <div className="flex items-end gap-3">
          <div className="grid gap-1.5">
            <Label htmlFor="job-trials">Trials</Label>
            <NativeSelect
              id="job-trials"
              onChange={(event) => chooseTrials(Number(event.target.value))}
              value={jobTrials}
            >
              {TrialOptions.map((trial) => (
                <NativeSelectOption key={trial} value={trial}>
                  {trial}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <Button disabled={!canStartJob} onClick={onJobStart} type="button">
            {isJobStarting ? <LoaderCircle className="animate-spin" /> : <Play />}
            Start run
          </Button>
        </div>
      </div>
      {hasSelection && (
        <div className="mt-4">
          <SelectedContestants />
        </div>
      )}
      {jobErrorMessage && (
        <Alert className="mt-4" variant="destructive">
          <AlertCircle />
          <AlertDescription>{jobErrorMessage}</AlertDescription>
        </Alert>
      )}
      {council.length > 0 && (
        <p className="mt-4 mb-0 border-border border-t pt-3 text-muted-foreground text-xs">
          <span className="mr-2">Judged by</span>
          {council.map((judge) => (
            <ContestantLabel key={judge} className="mr-3" index={index} isCompact slug={judge} />
          ))}
          {inspector && (
            <>
              <span className="mr-2">Threads inspected by</span>
              <ContestantLabel index={index} isCompact slug={inspector} />
            </>
          )}
        </p>
      )}
    </section>
  );
}
