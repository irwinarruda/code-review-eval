import { AlertCircle, LoaderCircle, Plus } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { BenchErrorCode } from '~/client/modules/bench/app/services/BenchService';
import { parsePullRequestInput } from '~/client/modules/bench/parsers/PullRequestInput';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Button } from '~/client/shared/components/ui/button';
import { Input } from '~/client/shared/components/ui/input';
import { Label } from '~/client/shared/components/ui/label';
import { clientErrorMessage } from '~/client/shared/error/ApiError';
import { useApp } from '~/client/shared/stores/app';

const PullRequestErrorMessages: Record<BenchErrorCode, string> = {
  [BenchErrorCode.Loading]: 'Could not load the bench.',
  [BenchErrorCode.Starting]: 'Could not start the run.',
  [BenchErrorCode.Stopping]: 'Could not stop the running job.',
  [BenchErrorCode.Deleting]: 'Could not delete the run.',
  [BenchErrorCode.Adding]: 'Could not add the pull request. Check the repository, the number and your GitHub login.',
};

export function AddPullRequestForm() {
  const isPullRequestAdding = useApp((state) => state.isPullRequestAdding);
  const pullRequestError = useApp((state) => state.pullRequestError);
  const addPullRequest = useApp((state) => state.addPullRequest);
  const clearPullRequestError = useApp((state) => state.clearPullRequestError);
  const [repo, setRepo] = useState('');
  const [number, setNumber] = useState('');
  const request = parsePullRequestInput(repo, number);
  const errorMessage = clientErrorMessage(pullRequestError, PullRequestErrorMessages);

  function onRepoChange(value: string) {
    setRepo(value);
    if (pullRequestError) clearPullRequestError();
  }

  function onNumberChange(value: string) {
    setNumber(value);
    if (pullRequestError) clearPullRequestError();
  }

  async function onPullRequestSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request) return;
    const pullRequest = await addPullRequest(request);
    if (!pullRequest) return;
    setRepo('');
    setNumber('');
  }

  return (
    <form className="border-border border-t bg-muted/30 px-4 py-3" onSubmit={onPullRequestSubmit}>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_5.5rem_auto]">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="pull-request-repo">Add a pull request</Label>
          <Input
            autoCapitalize="none"
            autoComplete="off"
            disabled={isPullRequestAdding}
            id="pull-request-repo"
            onChange={(event) => onRepoChange(event.target.value)}
            placeholder="owner/repo or its URL"
            spellCheck={false}
            value={repo}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="pull-request-number">Number</Label>
          <Input
            disabled={isPullRequestAdding}
            id="pull-request-number"
            inputMode="numeric"
            onChange={(event) => onNumberChange(event.target.value)}
            placeholder="25"
            value={number}
          />
        </div>
        <Button
          className="max-sm:col-span-2"
          disabled={!request || isPullRequestAdding}
          type="submit"
          variant="outline"
        >
          {isPullRequestAdding ? <LoaderCircle className="animate-spin" /> : <Plus />}
          {isPullRequestAdding ? 'Adding' : 'Add'}
        </Button>
      </div>
      {isPullRequestAdding && (
        <p className="mt-2 mb-0 text-muted-foreground text-xs" role="status">
          Reading the pull request from GitHub and freezing its two commits. This takes a few seconds.
        </p>
      )}
      {errorMessage && (
        <Alert className="mt-3" variant="destructive">
          <AlertCircle />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
