import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock,
  LoaderCircle,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  ShieldX,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import {
  buildAddTrialJob,
  buildAdversarialJob,
  buildRestartReviewsJob,
  buildRestartSingleRunJob,
  buildResumePullRequestJob,
  JudgeLaneStatus,
  type JudgeQueueItem,
  nextTrialFor,
  type PullRequestQueue,
  QueueItemStatus,
  type ReviewQueueItem,
} from '~/client/modules/bench/parsers/PullRequestQueue';
import { runPath } from '~/client/modules/bench/parsers/RunMatrix';
import { runKey } from '~/client/modules/bench/parsers/RunPlan';
import { ContestantLabel } from '~/client/shared/components/ContestantLabel';
import { Badge } from '~/client/shared/components/ui/badge';
import { Button } from '~/client/shared/components/ui/button';
import { cn } from '~/client/shared/components/ui/lib/utils';
import { NativeSelect, NativeSelectOption } from '~/client/shared/components/ui/native-select';
import { Progress } from '~/client/shared/components/ui/progress';
import { useApp } from '~/client/shared/stores/app';
import { type ContestantIndex, harnessLabel, modelName } from '~/client/shared/utils/Contestant';
import { formatCompact, formatCost, formatCount, formatDuration } from '~/client/shared/utils/Format';
import type { BenchRunDTO, ContestantDTO, ModelDTO } from '~/contracts/http/bench/bench';
import { JobMode } from '~/domain/bench/job';

function ReviewStatusBadge({ status }: { status: QueueItemStatus }) {
  if (status === QueueItemStatus.Running) {
    return (
      <Badge variant="info">
        <LoaderCircle aria-hidden="true" className="animate-spin" />
        Running
      </Badge>
    );
  }
  if (status === QueueItemStatus.Pending) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        <Circle aria-hidden="true" />
        Queued
      </Badge>
    );
  }
  if (status === QueueItemStatus.Clean) {
    return (
      <Badge variant="success">
        <ShieldCheck aria-hidden="true" />
        Clean
      </Badge>
    );
  }
  if (status === QueueItemStatus.RateLimited) {
    return (
      <Badge variant="warning">
        <Clock aria-hidden="true" />
        Rate limited
      </Badge>
    );
  }
  if (status === QueueItemStatus.Failed) {
    return (
      <Badge variant="destructive">
        <AlertCircle aria-hidden="true" />
        Failed
      </Badge>
    );
  }
  if (status === QueueItemStatus.FormatError) {
    return (
      <Badge variant="warning">
        <AlertTriangle aria-hidden="true" />
        Format error
      </Badge>
    );
  }
  if (status === QueueItemStatus.NeedsInspect) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        <ShieldQuestion aria-hidden="true" />
        Needs inspect
      </Badge>
    );
  }
  if (status === QueueItemStatus.Suspicious) {
    return (
      <Badge variant="warning">
        <ShieldAlert aria-hidden="true" />
        Suspicious
      </Badge>
    );
  }
  return (
    <Badge variant="destructive">
      <ShieldX aria-hidden="true" />
      Cheated
    </Badge>
  );
}

function JudgeStatusBadge({ status }: { status: JudgeLaneStatus }) {
  if (status === JudgeLaneStatus.Running) {
    return (
      <Badge variant="info">
        <LoaderCircle aria-hidden="true" className="animate-spin" />
        Running
      </Badge>
    );
  }
  if (status === JudgeLaneStatus.Pending) {
    return (
      <Badge variant="outline" className="text-muted-foreground">
        <Circle aria-hidden="true" />
        Queued
      </Badge>
    );
  }
  if (status === JudgeLaneStatus.Done) {
    return (
      <Badge variant="success">
        <CheckCircle2 aria-hidden="true" />
        Done
      </Badge>
    );
  }
  if (status === JudgeLaneStatus.Failed) {
    return (
      <Badge variant="destructive">
        <AlertCircle aria-hidden="true" />
        Failed
      </Badge>
    );
  }
  if (status === JudgeLaneStatus.Partial) {
    return (
      <Badge variant="warning">
        <Clock aria-hidden="true" />
        Partial
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="text-muted-foreground">
      Waiting
    </Badge>
  );
}

function ReviewRow({
  index,
  isBusy,
  item,
  nextTrial,
}: {
  index: ContestantIndex;
  isBusy: boolean;
  item: ReviewQueueItem;
  nextTrial: number;
}) {
  const startCustomJob = useApp((state) => state.startCustomJob);
  const deleteRun = useApp((state) => state.deleteRun);
  const deletingRunKey = useApp((state) => state.deletingRunKey);
  const isDeleting = deletingRunKey === runKey(item.pr, item.contestant, item.trial);
  const isRetry =
    item.status === QueueItemStatus.RateLimited ||
    item.status === QueueItemStatus.Failed ||
    item.status === QueueItemStatus.FormatError;

  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <ReviewStatusBadge status={item.status} />
          <ContestantLabel index={index} isCompact isEffortNamed slug={item.contestant} />
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            T{item.trial}
          </span>
        </div>
        {item.run && (
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground text-xs tabular-nums">
            <span>
              {item.run.confirmed !== undefined
                ? `${item.run.confirmed}/${item.run.issues} confirmed`
                : `${item.run.issues} ${item.run.issues === 1 ? 'issue' : 'issues'}`}
            </span>
            <span>{formatDuration(item.run.durationMs)}</span>
            {item.run.totalTokens !== undefined && <span>{formatCompact(item.run.totalTokens)} tok</span>}
            {item.run.costUsd !== undefined && <span>{formatCost(item.run.costUsd)}</span>}
          </div>
        )}
        {item.detail && (
          <p
            title={item.detail}
            className={cn(
              'mt-1 mb-0 truncate text-xs',
              item.status === QueueItemStatus.Failed || item.status === QueueItemStatus.Cheated
                ? 'text-destructive'
                : item.status === QueueItemStatus.RateLimited ||
                    item.status === QueueItemStatus.FormatError ||
                    item.status === QueueItemStatus.Suspicious
                  ? 'text-warning'
                  : 'text-muted-foreground'
            )}
          >
            {item.detail}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {item.run && (
          <Link
            href={runPath(item.pr, item.contestant, item.trial)}
            aria-label={`Open review for ${item.contestant} trial ${item.trial}`}
            title="Open review and thread"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-input/30 px-2 font-medium text-foreground text-xs transition-colors hover:bg-accent"
          >
            Open
            <ArrowUpRight aria-hidden="true" className="size-3" />
          </Link>
        )}
        <Button
          disabled={isBusy}
          onClick={() => void startCustomJob(buildRestartSingleRunJob(item.pr, item.contestant, item.trial))}
          size="xs"
          title={isRetry ? 'Cleanly retry this review' : 'Wipe and restart this review'}
          type="button"
          variant={isRetry ? 'secondary' : 'ghost'}
        >
          <RotateCcw aria-hidden="true" />
          {isRetry ? 'Retry' : 'Re-run'}
        </Button>
        <Button
          disabled={isBusy}
          onClick={() => void startCustomJob(buildAddTrialJob(item.pr, item.contestant, nextTrial))}
          size="xs"
          title={`Run trial ${nextTrial} for this model`}
          type="button"
          variant="ghost"
        >
          <Plus aria-hidden="true" />T{nextTrial}
        </Button>
        {item.run && (
          <Button
            aria-label={`Delete ${item.contestant} trial ${item.trial}`}
            disabled={isBusy || isDeleting}
            onClick={() => void deleteRun(item.pr, item.contestant, item.trial)}
            size="icon-xs"
            title="Delete this run and prune its findings"
            type="button"
            variant="ghost"
          >
            {isDeleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
          </Button>
        )}
      </div>
    </li>
  );
}

function JudgeRow({
  canRun,
  index,
  isBusy,
  item,
  pr,
}: {
  canRun: boolean;
  index: ContestantIndex;
  isBusy: boolean;
  item: JudgeQueueItem;
  pr: string;
}) {
  const startCustomJob = useApp((state) => state.startCustomJob);
  const percent = item.total > 0 ? Math.round((item.voted / item.total) * 100) : 0;
  const canResume = canRun && item.status !== JudgeLaneStatus.Done;
  const canRestart = canRun && (item.voted > 0 || item.batches > 0 || item.status === JudgeLaneStatus.Failed);

  return (
    <li className="px-3 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <JudgeStatusBadge status={item.status} />
          <ContestantLabel index={index} isCompact isEffortNamed slug={item.judge} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canResume && (
            <Button
              disabled={isBusy}
              onClick={() => void startCustomJob(buildAdversarialJob(pr, { judge: item.judge }))}
              size="xs"
              title="Resume this judge from the last saved batch"
              type="button"
              variant={
                item.status === JudgeLaneStatus.Failed || item.status === JudgeLaneStatus.Partial
                  ? 'secondary'
                  : 'ghost'
              }
            >
              <Play aria-hidden="true" />
              {item.voted > 0 || item.status === JudgeLaneStatus.Failed ? 'Resume' : 'Run'}
            </Button>
          )}
          {canRestart && (
            <Button
              disabled={isBusy}
              onClick={() => void startCustomJob(buildAdversarialJob(pr, { judge: item.judge, restart: true }))}
              size="xs"
              title="Clear this judge's votes on this PR and run again from scratch"
              type="button"
              variant="ghost"
            >
              <RotateCcw aria-hidden="true" />
              Restart
            </Button>
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Progress aria-label={`Judge progress for ${item.judge}`} className="flex-1" value={percent} />
        <span className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums">
          {item.voted}/{item.total}
        </span>
      </div>
      {(item.batches > 0 || item.durationMs !== undefined || item.costUsd !== undefined) && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground text-xs tabular-nums">
          {item.batches > 0 && (
            <span>
              {item.batches} {item.batches === 1 ? 'batch' : 'batches'}
            </span>
          )}
          {item.durationMs !== undefined && <span>{formatDuration(item.durationMs)}</span>}
          {item.totalTokens !== undefined && <span>{formatCompact(item.totalTokens)} tok</span>}
          {item.costUsd !== undefined && <span>{formatCost(item.costUsd)}</span>}
        </div>
      )}
      {item.detail && (
        <p
          title={item.detail}
          className={cn(
            'mt-1 mb-0 truncate text-xs',
            item.status === JudgeLaneStatus.Failed ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {item.detail}
        </p>
      )}
    </li>
  );
}

function QuickModelAdder({
  contestants,
  index,
  isBusy,
  models,
  onClose,
  pr,
  runs,
}: {
  contestants: ContestantDTO[];
  index: ContestantIndex;
  isBusy: boolean;
  models: ModelDTO[];
  onClose: () => void;
  pr: string;
  runs: BenchRunDTO[];
}) {
  const startCustomJob = useApp((state) => state.startCustomJob);
  const firstModel = models[0];
  const [selectedModelKey, setSelectedModelKey] = useState(
    firstModel ? `${firstModel.harness}:${firstModel.model}` : ''
  );
  const activeModel = models.find((item) => `${item.harness}:${item.model}` === selectedModelKey) ?? firstModel;
  const [selectedEffort, setSelectedEffort] = useState(activeModel?.defaultEffort ?? '');
  const [staged, setStaged] = useState<string[]>([]);

  const effectiveEffort = activeModel?.efforts.includes(selectedEffort)
    ? selectedEffort
    : (activeModel?.defaultEffort ?? '');
  const activeSlug = activeModel
    ? contestants.find(
        (candidate) =>
          candidate.harness === activeModel.harness &&
          candidate.model === activeModel.model &&
          candidate.effort === effectiveEffort
      )?.slug
    : undefined;

  function onModelChange(key: string) {
    setSelectedModelKey(key);
    const next = models.find((item) => `${item.harness}:${item.model}` === key);
    if (next) setSelectedEffort(next.defaultEffort);
  }

  function onStageCurrent() {
    if (!activeSlug || staged.includes(activeSlug)) return;
    setStaged([...staged, activeSlug]);
  }

  function onUnstage(slug: string) {
    setStaged(staged.filter((item) => item !== slug));
  }

  async function onRunStaged(mode: JobMode) {
    const targets = staged.length > 0 ? staged : activeSlug ? [activeSlug] : [];
    if (targets.length === 0) return;
    const trials = targets.reduce((highest, slug) => Math.max(highest, nextTrialFor(runs, pr, slug)), 1);
    const started = await startCustomJob({
      pullRequests: [pr],
      contestants: targets,
      trials,
      mode,
    });
    if (started) {
      setStaged([]);
      onClose();
    }
  }

  if (models.length === 0) {
    return null;
  }

  const targetCount = staged.length > 0 ? staged.length : activeSlug ? 1 : 0;

  return (
    <div className="border-border border-b bg-muted/30 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label="Choose model to add"
          onChange={(event) => onModelChange(event.target.value)}
          value={selectedModelKey}
        >
          {models.map((item) => {
            const key = `${item.harness}:${item.model}`;
            const label = modelName(item.model);
            return (
              <NativeSelectOption key={key} value={key}>
                {harnessLabel(item.harness)} · {label.name}
              </NativeSelectOption>
            );
          })}
        </NativeSelect>
        {activeModel && (
          <NativeSelect
            aria-label="Choose effort"
            onChange={(event) => setSelectedEffort(event.target.value)}
            value={effectiveEffort}
          >
            {activeModel.efforts.map((effort) => (
              <NativeSelectOption key={effort} value={effort}>
                {effort}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <Button
          disabled={!activeSlug || staged.includes(activeSlug)}
          onClick={onStageCurrent}
          size="sm"
          type="button"
          variant="outline"
        >
          <Plus aria-hidden="true" />
          Queue
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Button
            disabled={isBusy || targetCount === 0}
            onClick={() => void onRunStaged(JobMode.Review)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <Play aria-hidden="true" />
            Run {targetCount === 1 ? 'review' : `reviews (${targetCount})`}
          </Button>
          <Button
            disabled={isBusy || targetCount === 0}
            onClick={() => void onRunStaged(JobMode.Full)}
            size="sm"
            type="button"
          >
            <Play aria-hidden="true" />
            Run full {targetCount > 1 ? `(${targetCount})` : ''}
          </Button>
          <Button aria-label="Close model adder" onClick={onClose} size="icon-sm" type="button" variant="ghost">
            <X />
          </Button>
        </div>
      </div>
      {staged.length > 0 && (
        <ul className="mt-2.5 mb-0 flex list-none flex-wrap gap-1.5 p-0">
          {staged.map((slug) => {
            const trial = nextTrialFor(runs, pr, slug);
            return (
              <li
                key={slug}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs"
              >
                <ContestantLabel index={index} isCompact isEffortNamed slug={slug} />
                {trial > 1 && <span className="font-mono text-[11px] text-muted-foreground">T{trial}</span>}
                <button
                  aria-label={`Remove ${slug} from queue`}
                  className="ml-0.5 cursor-pointer rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={() => onUnstage(slug)}
                  type="button"
                >
                  <X className="size-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function PullRequestQueueCard({ index, queue }: { index: ContestantIndex; queue: PullRequestQueue }) {
  const [isAdding, setIsAdding] = useState(false);
  const models = useApp((state) => state.benchModels);
  const contestants = useApp((state) => state.benchContestants);
  const runs = useApp((state) => state.benchRuns);
  const hasRunningJob = useApp((state) => state.hasRunningJob);
  const isJobStarting = useApp((state) => state.isJobStarting);
  const startCustomJob = useApp((state) => state.startCustomJob);
  const isBusy = hasRunningJob || isJobStarting;
  const resumePayload = buildResumePullRequestJob(queue);
  const restartReviewsPayload = buildRestartReviewsJob(queue);
  const votedTotal = queue.judges.reduce((sum, judge) => sum + judge.voted, 0);
  const expectedVotes = queue.judges.reduce((sum, judge) => sum + judge.total, 0);

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 border-border border-b px-4 py-3.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 font-semibold text-foreground text-sm">{queue.pullRequest.title}</h3>
            {queue.isScored && <Badge variant="success">Scored</Badge>}
            {queue.runningCount > 0 && <Badge variant="info">{queue.runningCount} running</Badge>}
            {queue.failedCount > 0 && <Badge variant="warning">{queue.failedCount} needs retry</Badge>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-muted-foreground text-xs">
            <a
              className="font-mono hover:text-foreground hover:underline"
              href={queue.pullRequest.url}
              rel="noreferrer"
              target="_blank"
            >
              {queue.pullRequest.repo}#{queue.pullRequest.number}
            </a>
            <span className="tabular-nums">
              +{formatCount(queue.pullRequest.additions)} −{formatCount(queue.pullRequest.deletions)}
            </span>
            {queue.pullRequest.pinSource === 'force-push-history' && <span>pre-force-push snapshot</span>}
            {queue.pullRequest.pinSource === 'final-head' && <span className="text-warning">pinned at final head</span>}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 tabular-nums">
              1. Reviews: <strong>{queue.cleanCount}</strong>/{queue.reviews.length}
            </span>
            <span className="text-muted-foreground">→</span>
            <span
              className={cn(
                'rounded-md border px-2 py-0.5 tabular-nums',
                queue.unclusteredFindings > 0
                  ? 'border-warning-line bg-warning-soft text-warning'
                  : 'border-border bg-muted/40'
              )}
            >
              2. Clusters: <strong>{queue.clusters}</strong>
              {queue.unclusteredFindings > 0 && ` (+${queue.unclusteredFindings} new)`}
            </span>
            <span className="text-muted-foreground">→</span>
            <span className="rounded-md border border-border bg-muted/40 px-2 py-0.5 tabular-nums">
              3. Adversarial: <strong>{votedTotal}</strong>/{expectedVotes} votes
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {resumePayload && (
            <Button
              disabled={isBusy}
              onClick={() => void startCustomJob(resumePayload)}
              size="sm"
              title="Resume this pull request from where it left off"
              type="button"
            >
              <Play aria-hidden="true" />
              Resume
            </Button>
          )}
          <Button
            onClick={() => setIsAdding(!isAdding)}
            size="sm"
            type="button"
            variant={isAdding ? 'secondary' : 'outline'}
          >
            <Plus aria-hidden="true" />
            Add model
          </Button>
        </div>
      </header>

      {isAdding && (
        <QuickModelAdder
          contestants={contestants}
          index={index}
          isBusy={isBusy}
          models={models}
          onClose={() => setIsAdding(false)}
          pr={queue.pullRequest.id}
          runs={runs}
        />
      )}

      <div className="grid divide-y divide-border lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
        <section aria-label={`Code reviews for ${queue.pullRequest.id}`} className="min-w-0">
          <div className="flex items-center justify-between gap-2 bg-muted/30 px-3 py-2">
            <h4 className="m-0 font-medium text-muted-foreground text-xs uppercase tracking-wide">
              Code reviews ({queue.reviews.length})
            </h4>
            {restartReviewsPayload && (
              <Button
                disabled={isBusy}
                onClick={() => void startCustomJob(restartReviewsPayload)}
                size="xs"
                title="Wipe all saved reviews on this pull request and run them cleanly from scratch"
                type="button"
                variant="ghost"
              >
                <RotateCcw aria-hidden="true" />
                Restart reviews
              </Button>
            )}
          </div>
          {queue.reviews.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {queue.reviews.map((item) => (
                <ReviewRow
                  key={item.key}
                  index={index}
                  isBusy={isBusy}
                  item={item}
                  nextTrial={nextTrialFor(runs, item.pr, item.contestant)}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
              <p className="m-0 text-muted-foreground text-xs">No models have reviewed this pull request yet.</p>
              <Button onClick={() => setIsAdding(true)} size="xs" type="button" variant="outline">
                <Plus aria-hidden="true" />
                Add a model to start
              </Button>
            </div>
          )}
        </section>

        <section aria-label={`Adversarial council for ${queue.pullRequest.id}`} className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/30 px-3 py-2">
            <h4 className="m-0 font-medium text-muted-foreground text-xs uppercase tracking-wide">
              Adversarial council ({queue.judges.length})
            </h4>
            <div className="flex items-center gap-1">
              <Button
                disabled={isBusy || queue.cleanCount === 0}
                onClick={() => void startCustomJob(buildAdversarialJob(queue.pullRequest.id))}
                size="xs"
                title="Cluster new findings and run or resume adversarial judging"
                type="button"
                variant={queue.hasAdversarialWork ? 'secondary' : 'ghost'}
              >
                <Play aria-hidden="true" />
                {queue.hasJudgeVotes ? 'Resume' : 'Run'}
              </Button>
              {queue.hasJudgeVotes && (
                <Button
                  disabled={isBusy || queue.cleanCount === 0}
                  onClick={() => void startCustomJob(buildAdversarialJob(queue.pullRequest.id, { restart: true }))}
                  size="xs"
                  title="Clear all judge votes on this pull request and run adversarial judging from scratch"
                  type="button"
                  variant="ghost"
                >
                  <RotateCcw aria-hidden="true" />
                  Restart
                </Button>
              )}
            </div>
          </div>
          {queue.judges.length > 0 ? (
            <ul className="m-0 list-none divide-y divide-border p-0">
              {queue.judges.map((item) => (
                <JudgeRow
                  key={item.judge}
                  canRun={queue.cleanCount > 0}
                  index={index}
                  isBusy={isBusy}
                  item={item}
                  pr={queue.pullRequest.id}
                />
              ))}
            </ul>
          ) : (
            <p className="m-0 px-4 py-6 text-center text-muted-foreground text-xs">No council judge configured.</p>
          )}
        </section>
      </div>
    </article>
  );
}
