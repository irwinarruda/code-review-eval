import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { Button } from '~/client/shared/components/ui/button';
import { Checkbox } from '~/client/shared/components/ui/checkbox';
import { useApp } from '~/client/shared/stores/app';
import { formatCount } from '~/client/shared/utils/Format';
import { AddPullRequestForm } from './AddPullRequestForm';

export function PullRequestPanel() {
  const pullRequests = useApp((state) => state.benchPullRequests);
  const selectedIds = useApp((state) => state.selectedPullRequestIds);
  const togglePullRequest = useApp((state) => state.togglePullRequest);
  const toggleAllPullRequests = useApp((state) => state.toggleAllPullRequests);
  const isEverySelected = pullRequests.length > 0 && selectedIds.length === pullRequests.length;

  return (
    <section aria-labelledby="pull-requests-heading" className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <SectionHeading
          id="pull-requests-heading"
          description={`${selectedIds.length} of ${pullRequests.length} selected`}
        >
          Pull requests
        </SectionHeading>
        {pullRequests.length > 0 && (
          <Button onClick={toggleAllPullRequests} size="sm" type="button" variant="ghost">
            {isEverySelected ? 'Clear' : 'Select all'}
          </Button>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {pullRequests.length > 0 ? (
          <ul className="m-0 list-none divide-y divide-border p-0">
            {pullRequests.map((pullRequest) => (
              <li key={pullRequest.id}>
                <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/60">
                  <Checkbox
                    checked={selectedIds.includes(pullRequest.id)}
                    onCheckedChange={() => togglePullRequest(pullRequest.id)}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-foreground text-sm">{pullRequest.title}</span>
                    <span className="mt-0.5 flex flex-wrap gap-x-2 text-muted-foreground text-xs">
                      <span className="font-mono">
                        {pullRequest.repo}#{pullRequest.number}
                      </span>
                      <span className="tabular-nums">
                        +{formatCount(pullRequest.additions)} −{formatCount(pullRequest.deletions)}
                      </span>
                      {pullRequest.pinSource === 'force-push-history' && <span>pre-force-push snapshot</span>}
                      {pullRequest.pinSource === 'final-head' && (
                        <span className="text-warning">pinned at final head</span>
                      )}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 px-4 py-6 text-center text-muted-foreground text-sm">
            No pull request is frozen yet. Add the first one below.
          </p>
        )}
        <AddPullRequestForm />
      </div>
    </section>
  );
}
