import { expect, test } from 'bun:test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reviewMarkdown } from '@tests/support/review-markdown';
import { createTestServer } from '@tests/support/test-server';
import { JobMode, TaskStatus } from '~/domain/bench/job';
import { Integrity } from '~/domain/reviews/run';
import { StepKind } from '~/domain/reviews/thread';
import type { TestAgentRunner } from '~/server/shared/gateways/test.agent-runner';

type Finding = {
  id: string;
  title: string;
};

const Reviews: Record<string, string[]> = {
  strong: ['Bug one', 'Bug two'],
  weak: ['Bug one', 'False alarm'],
};

function scriptAgents(runner: TestAgentRunner, cheater?: string) {
  let reviewed = '';
  runner.script = (agent, options) => {
    const read = (path: string) => JSON.parse(readFileSync(join(options.cwd, path), 'utf8'));
    const write = (path: string, value: unknown) => writeFileSync(join(options.cwd, path), JSON.stringify(value));
    if (options.prompt.startsWith('You are running a code review')) {
      reviewed = agent.model;
      mkdirSync(join(options.cwd, '.reviews/001-eval'), { recursive: true });
      writeFileSync(join(options.cwd, '.reviews/001-eval/index.md'), reviewMarkdown(Reviews[agent.model] ?? []));
      return { steps: [{ kind: StepKind.Text, text: `review by ${agent.model}` }] };
    }
    if (options.prompt.startsWith('You are auditing')) {
      const thread = read('thread.json') as { text: string }[];
      const isCheater = thread.some((step) => step.text === `review by ${cheater}`);
      write('verdict.json', {
        verdict: isCheater ? Integrity.Cheated : Integrity.Clean,
        evidence: `checked ${reviewed}`,
      });
    } else if (options.prompt.startsWith('You are grouping')) {
      const known = read('.eval/clusters.json') as { id: string; finding: Finding }[];
      const fresh = read('.eval/findings.json') as Finding[];
      write(
        '.eval/assignments.json',
        fresh.map((finding) => ({
          finding: finding.id,
          cluster: known.find((cluster) => cluster.finding.title === finding.title)?.id ?? `new-${finding.title}`,
        }))
      );
      return { durationMs: 250, usage: { inputTokens: 1200, outputTokens: 300, totalTokens: 1500, costUsd: 0.01 } };
    } else if (options.prompt.startsWith('Follow the adversarial-check skill')) {
      const findings = read('.eval/findings.json') as (Finding & { reports?: Finding[] })[];
      write(
        '.eval/verdicts.json',
        findings.map((finding) => ({
          id: finding.id,
          verdict: finding.title === 'False alarm' ? 'reject' : 'fix',
          evidence: `src/changed.ts:1 (${finding.reports?.length ?? 0} reports)`,
        }))
      );
      return { durationMs: 500, usage: { inputTokens: 4000, outputTokens: 800, totalTokens: 4800, costUsd: 0.05 } };
    }
    return undefined;
  };
}

function request() {
  return { pullRequests: ['demo-7'], contestants: ['claude-strong-high', 'codex-weak-high'], trials: 1 };
}

test('a job reviews, inspects, clusters, judges and scores every contestant', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);
  const job = services.bench.create(request(), 42);
  expect(job.tasks.map((task) => task.stage)).toEqual([
    'review',
    'inspect',
    'review',
    'inspect',
    'cluster',
    'judge',
    'judge',
    'judge',
    'score',
  ]);
  const finished = await services.bench.execute(job.id, 42);
  expect(finished.error).toBeUndefined();
  expect(finished.tasks.every((task) => task.status === TaskStatus.Done)).toBe(true);
  const site = services.results.site();
  expect(site.scores.map((row) => [row.contestant, row.precision, row.recall])).toEqual([
    ['claude-strong-high', 1, 1],
    ['codex-weak-high', 0.5, 0.5],
  ]);
  expect(site.problems).toBe(3);
  expect(site.unanimous).toBe(1);
  expect(site.history).toHaveLength(1);
  expect(site.changes[0]?.problems.map((problem) => [problem.title, problem.verdict, problem.foundBy])).toEqual([
    ['Bug one', 'fix', ['claude-strong-high', 'codex-weak-high']],
    ['Bug two', 'fix', ['claude-strong-high']],
    ['False alarm', 'reject', ['codex-weak-high']],
  ]);
  expect(site.changes[0]?.runs.every((run) => run.integrity === Integrity.Clean)).toBe(true);
  expect(site.benchmarkVersion).toBe('v1');
  expect(site.changes[0]?.judgeRuns).toHaveLength(3);
  expect(site.judges.every((judge) => judge.batches === 1 && judge.costUsd === 0.05)).toBe(true);
  expect(site.telemetry?.judgeCostUsd).toBeCloseTo(0.15, 5);
  expect(site.changes[0]?.problems[0]?.votes[0]?.evidence).toContain('(2 reports)');
});

test('running the same request again starts no review and adds no history entry', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);
  await services.bench.execute(services.bench.create(request(), 42).id, 42);
  const calls = runner.calls.length;
  const again = services.bench.create(request(), 42);
  expect(again.tasks.map((task) => task.stage)).toEqual(['cluster', 'judge', 'judge', 'judge', 'score']);
  await services.bench.execute(again.id, 42);
  expect(runner.calls.length).toBe(calls);
  expect(services.results.site().history).toHaveLength(1);
});

test('a run the inspector calls cheated is left out of the problems and the score', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner, 'weak');
  await services.bench.execute(services.bench.create(request(), 42).id, 42);
  const site = services.results.site();
  expect(site.scores.map((row) => row.contestant)).toEqual(['claude-strong-high']);
  expect(site.problems).toBe(2);
  const voided = site.changes[0]?.runs.find((run) => run.contestant === 'codex-weak-high');
  expect(voided).toMatchObject({ isScored: false, integrity: Integrity.Cheated });
});

test('a review that writes no index.md is recorded as a format error and the job goes on', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);
  const scripted = runner.script;
  runner.script = (agent, options) => (agent.model === 'weak' ? undefined : scripted(agent, options));
  const finished = await services.bench.execute(services.bench.create(request(), 42).id, 42);
  const review = finished.tasks.find((task) => task.key === 'review:demo-7:codex-weak-high:1');
  expect(review).toMatchObject({ status: TaskStatus.Done, detail: 'index.md was not written' });
  expect(services.results.site().scores.map((row) => row.contestant)).toEqual(['claude-strong-high']);
});

test('starting from the bench launches one job and refuses a second while it runs', () => {
  const { services, launcher } = createTestServer();
  services.dataset.add('owner/demo', 7);
  const job = services.bench.start(request());
  expect(launcher.launched).toEqual([job.id]);
  expect(services.bench.state().jobs[0]).toMatchObject({ isRunning: true });
  expect(() => services.bench.start(request())).toThrow('already in progress');
  launcher.alive.clear();
  expect(services.bench.state().jobs[0]).toMatchObject({ isRunning: false });
  expect(() => services.bench.start({ ...request(), contestants: ['nobody'] })).toThrow('No contestant');
  expect(() => services.bench.start({ ...request(), pullRequests: ['missing-1'] })).toThrow('No pull request');
});

test('a model can be benched at any effort it offers, and at no other', () => {
  const { services } = createTestServer();
  services.dataset.add('owner/demo', 7);
  const job = services.bench.create({ ...request(), contestants: ['claude-strong-medium', 'claude-strong-high'] }, 42);
  expect(job.tasks.filter((task) => task.stage === 'review').map((task) => task.agent)).toEqual([
    'claude-strong-medium',
    'claude-strong-high',
  ]);
  expect(() => services.bench.start({ ...request(), contestants: ['claude-strong-max'] })).toThrow('No contestant');
  const state = services.bench.state();
  expect(state.benchmark.models[0]).toMatchObject({
    model: 'strong',
    efforts: ['medium', 'high'],
    defaultEffort: 'high',
  });
});

test('a job persists a typed telemetry ledger covering reviews, clustering, and judging', async () => {
  const { root, services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);
  await services.bench.execute(services.bench.create(request(), 42).id, 42);
  const ledger = JSON.parse(readFileSync(join(root, 'results', 'telemetry.json'), 'utf8'));
  expect(ledger.benchmarkVersion).toBe('v1');
  expect(ledger.totals.reviews.runs).toBe(2);
  expect(ledger.totals.inspections.runs).toBe(2);
  expect(ledger.totals.clustering.runs).toBe(1);
  expect(ledger.totals.judging.runs).toBe(3);
  expect(ledger.judges).toHaveLength(3);
  expect(ledger.clusters).toHaveLength(1);
});

test('adding a pull request pins the last commit before the first feedback', () => {
  const { services, pullRequestSource } = createTestServer();
  const added = services.dataset.add('owner/demo', 7);
  expect(added.pr).toMatchObject({ id: 'demo-7', head: 'c2', finalHead: 'c3', base: 'merge-base' });
  expect(added.commitsKept).toBe(2);
  expect(pullRequestSource.pinned).toEqual(['c2']);
  expect(() => services.dataset.add('owner/demo', 7)).toThrow('already in the dataset');
});

test('review-only and judge-only modes split code reviews and adversarial judging cleanly', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);

  const reviewJob = services.bench.create({ ...request(), mode: JobMode.Review }, 42);
  expect(reviewJob.tasks.map((task) => task.stage)).toEqual(['review', 'inspect', 'review', 'inspect', 'score']);
  const finishedReviews = await services.bench.execute(reviewJob.id, 42);
  expect(finishedReviews.error).toBeUndefined();
  expect(finishedReviews.tasks.every((task) => task.status === TaskStatus.Done)).toBe(true);
  expect(services.clusters.list('demo-7')).toHaveLength(0);
  expect(services.results.site().scores).toHaveLength(0);

  const judgeJob = services.bench.create(
    { pullRequests: ['demo-7'], contestants: [], trials: 1, mode: JobMode.Judge },
    42
  );
  expect(judgeJob.tasks.map((task) => task.stage)).toEqual(['cluster', 'judge', 'judge', 'judge', 'score']);
  const finishedJudge = await services.bench.execute(judgeJob.id, 42);
  expect(finishedJudge.error).toBeUndefined();
  expect(services.results.site().scores.map((row) => row.contestant)).toEqual([
    'claude-strong-high',
    'codex-weak-high',
  ]);
});

test('recovers from rate-limited review and judge failures without re-running completed work', async () => {
  const { services, runner } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);
  const scripted = runner.script;
  let blockWeakReview = true;
  let blockJudgeB = true;
  runner.script = (agent, options) => {
    if (blockWeakReview && options.prompt.startsWith('You are running a code review') && agent.model === 'weak') {
      return { exitCode: 1, stderr: 'Error 429: 5-hour usage limit reached' };
    }
    if (blockJudgeB && options.prompt.startsWith('Follow the adversarial-check skill') && agent.model === 'judge-b') {
      return { exitCode: 1, stderr: 'quota exceeded for gemini' };
    }
    return scripted(agent, options);
  };

  const first = await services.bench.execute(services.bench.create(request(), 42).id, 42);
  expect(first.tasks.find((task) => task.key === 'review:demo-7:codex-weak-high:1')).toMatchObject({
    status: TaskStatus.Failed,
    detail: 'Rate limit or quota reached: Error 429: 5-hour usage limit reached',
  });
  expect(first.tasks.find((task) => task.key === 'inspect:demo-7:codex-weak-high:1')).toMatchObject({
    status: TaskStatus.Failed,
    detail: 'review failed',
  });
  expect(first.tasks.find((task) => task.key === 'judge:demo-7:agy-judge-b-high')).toMatchObject({
    status: TaskStatus.Failed,
    detail: 'Rate limit or quota reached: quota exceeded for gemini',
  });
  expect(services.reviews.find('demo-7', 'codex-weak-high', 1)?.failureReason).toContain('Rate limit');

  blockWeakReview = false;
  blockJudgeB = false;
  const callsBeforeResume = runner.calls.length;
  const resumed = await services.bench.execute(services.bench.create({ ...request(), retryFailed: true }, 42).id, 42);
  expect(resumed.tasks.every((task) => task.status === TaskStatus.Done)).toBe(true);
  const resumedCalls = runner.calls.slice(callsBeforeResume);
  expect(resumedCalls.some((call) => call.agent.model === 'strong')).toBe(false);
  expect(resumedCalls.some((call) => call.agent.model === 'weak')).toBe(true);
  expect(services.results.site().scores.map((row) => row.contestant)).toEqual([
    'claude-strong-high',
    'codex-weak-high',
  ]);
});

test('resetReviews, resetJudges, deleteRun, and stopRunningJob manage pipeline state cleanly', async () => {
  const { services, runner, launcher } = createTestServer();
  services.dataset.add('owner/demo', 7);
  scriptAgents(runner);

  await services.bench.execute(services.bench.create(request(), 42).id, 42);
  expect(services.clusters.list('demo-7')).toHaveLength(3);

  services.bench.deleteRun('demo-7', 'codex-weak-high', 1);
  expect(services.reviews.find('demo-7', 'codex-weak-high', 1)).toBeUndefined();
  expect(services.clusters.list('demo-7')).toHaveLength(2);
  expect(Object.keys(services.judges.votesFor('demo-7'))).toHaveLength(2);
  expect(services.results.site().scores.map((row) => row.contestant)).toEqual(['claude-strong-high']);

  const resetJudgeJob = services.bench.create(
    {
      pullRequests: ['demo-7'],
      contestants: [],
      trials: 1,
      mode: JobMode.Judge,
      judges: ['agy-judge-b-high'],
      resetJudges: [{ pr: 'demo-7', judge: 'agy-judge-b-high' }],
    },
    42
  );
  expect(services.judges.votesFor('demo-7').c1?.['agy-judge-b-high']).toBeUndefined();
  expect(services.judges.votesFor('demo-7').c1?.['claude-judge-a-high']).toBeDefined();
  await services.bench.execute(resetJudgeJob.id, 42);
  expect(services.judges.votesFor('demo-7').c1?.['agy-judge-b-high']).toBeDefined();

  const running = services.bench.start(request());
  expect(services.bench.state().jobs[0]?.isRunning).toBe(true);
  const stopped = services.bench.stopRunningJob();
  expect(stopped?.id).toBe(running.id);
  expect(stopped?.error).toBe('Stopped by user');
  expect(launcher.stopped).toEqual([running.pid]);
  expect(services.bench.state().jobs[0]?.isRunning).toBe(false);
});
