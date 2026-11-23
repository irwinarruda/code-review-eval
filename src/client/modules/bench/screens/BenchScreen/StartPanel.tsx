import { AlertCircle, LoaderCircle, Play, Square } from 'lucide-react';
import { BenchErrorCode, MaxTrials } from '~/client/modules/bench/app/services/BenchService';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Button } from '~/client/shared/components/ui/button';
import { Checkbox } from '~/client/shared/components/ui/checkbox';
import { Label } from '~/client/shared/components/ui/label';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { NativeSelect, NativeSelectOption } from '~/client/shared/components/ui/native-select';
import { clientErrorMessage } from '~/client/shared/error/ApiError';
import { useApp } from '~/client/shared/stores/app';
import { indexContestants } from '~/client/shared/utils/Contestant';
import { JobMode } from '~/domain/bench/job';
import { SelectedContestants } from './SelectedContestants';

const JobErrorMessages: Record<BenchErrorCode, string> = {
  [BenchErrorCode.Loading]: 'Could not load the bench.',
  [BenchErrorCode.Starting]: 'Could not start the run. Check the terminal running the local server.',
  [BenchErrorCode.Stopping]: 'Could not stop the running job.',
  [BenchErrorCode.Deleting]: 'Could not delete the run.',
  [BenchErrorCode.Adding]: 'Could not add the pull request.',
};
const TrialOptions = Array.from({ length: MaxTrials }, (_, index) => index + 1);
const ModeOptions: { value: JobMode; label: string; hint: string }[] = [
  {
    value: JobMode.Full,
    label: 'Full pipeline',
    hint: 'Reviews, inspection, clustering, adversarial council and score',
  },
  { value: JobMode.Review, label: 'Reviews only', hint: 'Reviews and inspection only — save judge quota for later' },
  {
    value: JobMode.Judge,
    label: 'Adversarial only',
    hint: 'Cluster new findings, run or resume council judges and score',
  },
];

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function StartPanel() {
  const pullRequestCount = useApp((state) => state.selectedPullRequestIds.length);
  const contestantCount = useApp((state) => state.selectedContestantSlugs.length);
  const jobTrials = useApp((state) => state.jobTrials);
  const jobMode = useApp((state) => state.jobMode);
  const retryFailed = useApp((state) => state.retryFailed);
  const runsRequested = useApp((state) => state.runsRequested);
  const runsToStart = useApp((state) => state.runsToStart);
  const runsToSkip = useApp((state) => state.runsToSkip);
  const runsFailed = useApp((state) => state.runsFailed);
  const canStartJob = useApp((state) => state.canStartJob);
  const hasRunningJob = useApp((state) => state.hasRunningJob);
  const isJobStarting = useApp((state) => state.isJobStarting);
  const isJobStopping = useApp((state) => state.isJobStopping);
  const jobError = useApp((state) => state.jobError);
  const council = useApp((state) => state.benchCouncil);
  const inspector = useApp((state) => state.benchInspector);
  const agents = useApp((state) => state.benchAgents);
  const index = indexContestants(agents);
  const chooseTrials = useApp((state) => state.chooseTrials);
  const chooseJobMode = useApp((state) => state.chooseJobMode);
  const toggleRetryFailed = useApp((state) => state.toggleRetryFailed);
  const startJob = useApp((state) => state.startJob);
  const stopJob = useApp((state) => state.stopJob);
  const jobErrorMessage = clientErrorMessage(jobError, JobErrorMessages);
  const isJudgeOnly = jobMode === JobMode.Judge;
  const hasSelection = isJudgeOnly ? pullRequestCount > 0 : runsRequested > 0;
  const activeMode = ModeOptions.find((option) => option.value === jobMode) ?? ModeOptions[0];

  async function onJobStart() {
    await startJob();
  }

  async function onJobStop() {
    await stopJob();
  }

  return (
    <section aria-labelledby="start-heading" className="min-w-0 rounded-xl border border-border bg-card px-4 py-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-border border-b pb-3">
        <div
          role="radiogroup"
          aria-label="Pipeline mode"
          className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5"
        >
          {ModeOptions.map((option) => {
            const isSelected = option.value === jobMode;
            return (
              <button
                key={option.value}
                aria-checked={isSelected}
                className={cn(
                  'cursor-pointer rounded-md px-2.5 py-1 font-medium text-xs transition-colors',
                  isSelected ? 'bg-card text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => chooseJobMode(option.value)}
                role="radio"
                type="button"
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <span className="text-muted-foreground text-xs">{activeMode?.hint}</span>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h2 id="start-heading" className="m-0 font-medium text-muted-foreground text-sm">
            {isJudgeOnly ? 'Pull requests to judge' : 'Review runs to start'}
          </h2>
          <p className="m-0 font-semibold text-4xl text-foreground leading-tight">
            {isJudgeOnly ? pullRequestCount : runsToStart}
          </p>
          {isJudgeOnly ? (
            hasSelection ? (
              <p className="m-0 text-pretty text-muted-foreground text-sm">
                Cluster new findings and run or resume {plural(council.length, 'council judge')} across{' '}
                {plural(pullRequestCount, 'pull request')}.
              </p>
            ) : (
              <p className="m-0 text-pretty text-muted-foreground text-sm">
                Select at least one pull request to run adversarial judging.
              </p>
            )
          ) : hasSelection ? (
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
          {!isJudgeOnly && runsFailed > 0 && (
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 text-warning text-xs">
              <Checkbox checked={retryFailed} onCheckedChange={toggleRetryFailed} />
              <span>Retry {plural(runsFailed, 'failed or rate-limited run')} in this selection</span>
            </label>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {!isJudgeOnly && (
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
          )}
          {hasRunningJob && (
            <Button disabled={isJobStopping} onClick={onJobStop} type="button" variant="destructive">
              {isJobStopping ? <LoaderCircle className="animate-spin" /> : <Square />}
              Stop job
            </Button>
          )}
          <Button disabled={!canStartJob || hasRunningJob} onClick={onJobStart} type="button">
            {isJobStarting ? <LoaderCircle className="animate-spin" /> : <Play />}
            {isJudgeOnly ? 'Run adversarial' : jobMode === JobMode.Review ? 'Start reviews' : 'Start run'}
          </Button>
        </div>
      </div>
      {!isJudgeOnly && hasSelection && (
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
