import { GitPullRequest } from 'lucide-react';
import { buildPullRequestQueues } from '~/client/modules/bench/parsers/PullRequestQueue';
import { ListEmptyState } from '~/client/shared/components/ListEmptyState';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { useApp } from '~/client/shared/stores/app';
import { indexContestants } from '~/client/shared/utils/Contestant';
import { PullRequestQueueCard } from './PullRequestQueueCard';

export function PullRequestQueuePanel() {
  const pullRequests = useApp((state) => state.benchPullRequests);
  const pullRequestStates = useApp((state) => state.benchPullRequestStates);
  const runs = useApp((state) => state.benchRuns);
  const jobs = useApp((state) => state.benchJobs);
  const council = useApp((state) => state.benchCouncil);
  const contestants = useApp((state) => state.benchContestants);
  const agents = useApp((state) => state.benchAgents);
  const index = indexContestants([...agents, ...contestants]);
  const queues = buildPullRequestQueues(pullRequests, pullRequestStates, runs, jobs, council);

  return (
    <section aria-labelledby="queues-heading" className="min-w-0">
      <SectionHeading
        id="queues-heading"
        count={queues.length}
        description="Per-PR run queue: add models, retry rate-limited reviews, delete noisy runs, or run and resume adversarial judging separately when limits reset."
      >
        Pull request queues
      </SectionHeading>
      {queues.length > 0 ? (
        <div className="flex flex-col gap-4">
          {queues.map((queue) => (
            <PullRequestQueueCard key={queue.pullRequest.id} index={index} queue={queue} />
          ))}
        </div>
      ) : (
        <ListEmptyState
          className="rounded-xl border border-border border-solid bg-card py-8"
          description="Pin a pull request above to queue models and track review and adversarial progress."
          icon={GitPullRequest}
          title="No pull request queued yet"
        />
      )}
    </section>
  );
}
