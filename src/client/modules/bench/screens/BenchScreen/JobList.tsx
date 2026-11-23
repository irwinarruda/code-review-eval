import { ListChecks } from 'lucide-react';
import { ListEmptyState } from '~/client/shared/components/ListEmptyState';
import { SectionHeading } from '~/client/shared/components/SectionHeading';
import { useApp } from '~/client/shared/stores/app';
import { indexContestants } from '~/client/shared/utils/Contestant';
import { JobCard } from './JobCard';

export function JobList() {
  const jobs = useApp((state) => state.benchJobs);
  const contestants = useApp((state) => state.benchContestants);
  const isBenchPolling = useApp((state) => state.isBenchPolling);
  const agents = useApp((state) => state.benchAgents);
  const index = indexContestants([...agents, ...contestants]);

  return (
    <section aria-labelledby="jobs-heading" className="min-w-0">
      <SectionHeading
        id="jobs-heading"
        count={jobs.length}
        description={isBenchPolling ? 'Live: refreshing every 2 seconds while a job runs.' : undefined}
      >
        Jobs
      </SectionHeading>
      {jobs.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {jobs.map((job) => (
            <li key={job.id}>
              <JobCard index={index} job={job} />
            </li>
          ))}
        </ul>
      ) : (
        <ListEmptyState
          className="rounded-xl border border-border border-solid bg-card py-8"
          description="Start a run above and its progress shows up here."
          icon={ListChecks}
          title="No job has run yet"
        />
      )}
    </section>
  );
}
