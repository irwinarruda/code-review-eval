import { AlertCircle, ChevronRight, LoaderCircle, RotateCcw, Square } from 'lucide-react';
import { useState } from 'react';
import { TaskStatusBadge } from '~/client/modules/bench/components/TaskStatusBadge';
import { groupTasksByStage, jobProgress, taskElapsedMs } from '~/client/modules/bench/parsers/JobProgress';
import { buildResumeJob, canResumeJob } from '~/client/modules/bench/parsers/PullRequestQueue';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Alert, AlertDescription } from '~/client/shared/components/ui/alert';
import { Badge } from '~/client/shared/components/ui/badge';
import { Button } from '~/client/shared/components/ui/button';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { Progress } from '~/client/shared/components/ui/progress';
import { useNow } from '~/client/shared/hooks/useNow';
import { useApp } from '~/client/shared/stores/app';
import type { ContestantIndex } from '~/client/shared/utils/Contestant';
import { formatDuration, formatLocalMinute } from '~/client/shared/utils/Format';
import type { JobDTO, TaskDTO } from '~/contracts/http/bench/bench';
import { JobMode, Stage } from '~/domain/bench/job';

const StageLabels: Record<string, string> = {
  [Stage.Review]: 'Review',
  [Stage.Inspect]: 'Inspect',
  [Stage.Cluster]: 'Cluster',
  [Stage.Judge]: 'Judge',
  [Stage.Score]: 'Score',
};

const ModeLabels: Record<string, string> = {
  [JobMode.Review]: 'Reviews only',
  [JobMode.Judge]: 'Adversarial only',
};

function JobStatusBadge({ failed, job }: { failed: number; job: JobDTO }) {
  if (job.isRunning) return <Badge variant="info">Running</Badge>;
  if (job.error) return <Badge variant="destructive">Failed</Badge>;
  if (failed > 0) return <Badge variant="warning">{failed} failed</Badge>;
  return <Badge variant="success">Done</Badge>;
}

function taskTarget(task: TaskDTO) {
  const parts = [task.pr, task.trial === undefined ? undefined : `trial ${task.trial}`].filter(
    (part) => part !== undefined
  );
  if (parts.length > 0) return parts.join(' · ');
  return task.agent ? undefined : 'All pull requests';
}

export function JobCard({ index, job }: { index: ContestantIndex; job: JobDTO }) {
  const [isOpen, setIsOpen] = useState(job.isRunning);
  const hasRunningJob = useApp((state) => state.hasRunningJob);
  const isJobStarting = useApp((state) => state.isJobStarting);
  const isJobStopping = useApp((state) => state.isJobStopping);
  const startCustomJob = useApp((state) => state.startCustomJob);
  const stopJob = useApp((state) => state.stopJob);
  const now = useNow(job.isRunning);
  const progress = jobProgress(job);
  const groups = groupTasksByStage(job.tasks);
  const elapsed = (job.finishedAt ? Date.parse(job.finishedAt) : now) - Date.parse(job.startedAt);
  const bodyId = `job-${job.id}`;
  const modeLabel = job.mode ? ModeLabels[job.mode] : undefined;
  const resumable = canResumeJob(job);

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center gap-2 pr-3">
        <button
          type="button"
          aria-controls={bodyId}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
          className="grid min-w-0 flex-1 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <JobStatusBadge failed={progress.failed} job={job} />
              {modeLabel && <Badge variant="outline">{modeLabel}</Badge>}
              <span className="font-medium text-foreground text-sm">Started {formatLocalMinute(job.startedAt)}</span>
              <span className="text-muted-foreground text-xs tabular-nums">{formatDuration(Math.max(0, elapsed))}</span>
            </span>
            <span className="mt-1 block text-muted-foreground text-xs">
              {job.mode === JobMode.Judge
                ? `${job.pullRequests.length} pull requests · adversarial council`
                : `${job.pullRequests.length} pull requests × ${job.contestants.length} contestants × ${job.trials} trials`}
              {' · '}
              {progress.finished} of {progress.total} tasks finished
            </span>
          </span>
          <ChevronRight
            aria-hidden="true"
            className={cn('size-4 text-muted-foreground transition-transform', isOpen && 'rotate-90')}
          />
        </button>
        {job.isRunning && (
          <Button disabled={isJobStopping} onClick={() => void stopJob()} size="xs" type="button" variant="destructive">
            {isJobStopping ? <LoaderCircle className="animate-spin" /> : <Square />}
            Stop
          </Button>
        )}
        {resumable && (
          <Button
            disabled={hasRunningJob || isJobStarting}
            onClick={() => void startCustomJob(buildResumeJob(job))}
            size="xs"
            title="Resume from where this job stopped, retrying failed tasks and skipping completed work"
            type="button"
            variant="secondary"
          >
            <RotateCcw aria-hidden="true" />
            Resume
          </Button>
        )}
      </div>
      {job.isRunning && <Progress aria-label="Job progress" className="px-4 pb-3" value={progress.percent} />}
      {job.error && (
        <div className="px-4 pb-3">
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription className="break-words">{job.error}</AlertDescription>
          </Alert>
        </div>
      )}
      {isOpen && (
        <div id={bodyId} className="border-border border-t">
          {groups.map((group) => (
            <section key={group.stage} aria-label={StageLabels[group.stage] ?? group.stage}>
              <h3 className="m-0 flex items-center justify-between gap-2 bg-muted/40 px-4 py-1.5 font-medium text-muted-foreground text-xs">
                {StageLabels[group.stage] ?? group.stage}
                <span className="font-normal tabular-nums">
                  {group.finished}/{group.tasks.length}
                </span>
              </h3>
              <ul className="m-0 list-none divide-y divide-border p-0">
                {group.tasks.map((task) => (
                  <li
                    key={task.key}
                    className="grid grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2"
                  >
                    <TaskStatusBadge status={task.status} />
                    <span className="min-w-0">
                      <span className="flex min-w-0 flex-col gap-x-2 text-sm sm:flex-row sm:items-center">
                        {task.agent && <ContestantLabel index={index} slug={task.agent} />}
                        <span className="min-w-0 truncate text-muted-foreground">{taskTarget(task)}</span>
                      </span>
                      {task.detail && (
                        <span className="block truncate text-muted-foreground text-xs">{task.detail}</span>
                      )}
                    </span>
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {formatDuration(taskElapsedMs(task, now))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {groups.length === 0 && (
            <p className="m-0 px-4 py-4 text-center text-muted-foreground text-sm">This job has no task yet.</p>
          )}
        </div>
      )}
    </article>
  );
}
