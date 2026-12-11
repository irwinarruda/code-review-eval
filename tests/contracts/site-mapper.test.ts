import { expect, test } from 'bun:test';
import { filterSiteByChanges } from '~/client/modules/results/parsers/FilterSite';
import { type SiteChange, toSiteResponse } from '~/contracts/http/results/site-mapper';
import type { Cluster } from '~/domain/judging/cluster';
import { Verdict } from '~/domain/judging/verdict';
import { Harness } from '~/domain/reviews/agent';
import type { Issue } from '~/domain/reviews/review';
import { Integrity, type Run } from '~/domain/reviews/run';

const Council = [
  { harness: Harness.Claude, model: 'judge-a', effort: 'high' },
  { harness: Harness.Claude, model: 'judge-b', effort: 'high' },
];
const JudgeA = 'claude-judge-a-high';
const JudgeB = 'claude-judge-b-high';

function issue(title: string): Issue {
  return { title, severity: 'High', origin: '', scenario: '', where: '', why: '', fix: '' };
}

function run(pr: string, model: string, findings: string[]): Run {
  const contestant = `claude-${model}-high`;
  return {
    pr,
    contestant,
    agent: { harness: Harness.Claude, model, effort: 'high' },
    trial: 1,
    skill: '',
    harnessVersion: '',
    startedAt: '',
    durationMs: 1,
    exitCode: 0,
    usage: {},
    flags: [],
    rareCases: 0,
    recommendations: 0,
    findings: findings.map((title, position) => ({ id: `${contestant}.1.${position + 1}`, ...issue(title) })),
  };
}

function change(id: string, runs: Run[], clusters: Cluster[], voted: string[]): SiteChange {
  const both = { [JudgeA]: { verdict: Verdict.Fix, evidence: '' }, [JudgeB]: { verdict: Verdict.Fix, evidence: '' } };
  return {
    pr: {
      id,
      repo: 'o/r',
      number: 1,
      title: id,
      body: '',
      base: '',
      head: '',
      finalHead: '',
      additions: 0,
      deletions: 0,
    },
    runs,
    clusters,
    votes: Object.fromEntries(voted.map((cluster) => [cluster, both])),
  };
}

function judgedThenNewReview() {
  const judged = run('pr-1', 'old', ['real bug']);
  const pending = run('pr-1', 'new', ['real bug', 'unseen bug']);
  const clusters = [{ id: 'c1', findings: ['claude-old-high.1.1'], representative: issue('real bug') }];
  return change('pr-1', [judged, pending], clusters, ['c1']);
}

test('a review that is not judged yet waits off the leaderboard instead of blanking it', () => {
  const site = toSiteResponse({ generatedAt: '', council: Council, changes: [judgedThenNewReview()], history: [] });

  expect(site.problems).toBe(1);
  expect(site.scores.map((row) => [row.contestant, row.f1])).toEqual([['claude-old-high', 1]]);
  expect(site.changes[0]?.problems[0]?.verdict).toBe(Verdict.Fix);
  expect(site.changes[0]?.runs.map((row) => [row.contestant, row.confirmed])).toEqual([
    ['claude-old-high', 1],
    ['claude-new-high', undefined],
  ]);
});

test('a problem the council has not voted on yet stays out of everyone’s recall', () => {
  const pending = judgedThenNewReview();
  pending.clusters.push({ id: 'c2', findings: ['claude-new-high.1.2'], representative: issue('unseen bug') });
  const site = toSiteResponse({ generatedAt: '', council: Council, changes: [pending], history: [] });

  expect(site.problems).toBe(1);
  expect(site.scores.map((row) => [row.contestant, row.recall])).toEqual([['claude-old-high', 1]]);
  expect(site.changes[0]?.problems.map((problem) => problem.verdict)).toEqual([Verdict.Fix, undefined]);
});

test('a pull request no judge has seen yet adds nothing to the leaderboard', () => {
  const unseen = change('pr-1', [run('pr-1', 'old', ['real bug']), run('pr-1', 'quiet', [])], [], []);
  const site = toSiteResponse({ generatedAt: '', council: Council, changes: [unseen], history: [] });

  expect(site.scores).toEqual([]);
  expect(site.changes[0]?.runs.map((row) => row.confirmed)).toEqual([undefined, undefined]);
});

test('filtering by pull request keeps the judged reviews of a pull request with one still pending', () => {
  const other = change(
    'pr-2',
    [run('pr-2', 'old', ['other bug'])],
    [{ id: 'c1', findings: ['claude-old-high.1.1'], representative: issue('other bug') }],
    ['c1']
  );
  const site = toSiteResponse({
    generatedAt: '',
    council: Council,
    changes: [judgedThenNewReview(), other],
    history: [],
  });
  const filtered = filterSiteByChanges(site, ['pr-1']);

  expect(filtered.scores.map((row) => [row.contestant, row.f1])).toEqual([['claude-old-high', 1]]);
});

test('the total cost and time count inspection and clustering, not only reviews and judging', () => {
  const reviewed = run('pr-1', 'old', ['real bug']);
  reviewed.usage = { costUsd: 10 };
  reviewed.inspection = {
    verdict: Integrity.Clean,
    evidence: '',
    inspector: 'inspector',
    durationMs: 20,
    usage: { costUsd: 2 },
  };
  const judged = change(
    'pr-1',
    [reviewed],
    [{ id: 'c1', findings: ['claude-old-high.1.1'], representative: issue('real bug') }],
    ['c1']
  );
  judged.clusterRuns = [
    {
      id: 'cluster-1',
      pr: 'pr-1',
      benchmarkVersion: 'v1',
      clusterer: 'claude-clusterer-high',
      agent: { harness: Harness.Claude, model: 'clusterer', effort: 'high' },
      harnessVersion: '',
      sandbox: 'host',
      startedAt: '',
      finishedAt: '',
      durationMs: 300,
      exitCode: 0,
      usage: { costUsd: 0.5 },
      stepCount: 0,
      toolCallCount: 0,
      flags: [],
      findingsAssigned: 1,
      clustersBefore: 0,
      clustersAfter: 1,
    },
  ];
  const site = toSiteResponse({ generatedAt: '', council: Council, changes: [judged], history: [] });

  expect(site.telemetry?.totalCostUsd).toBe(12.5);
  expect(site.telemetry?.totalDurationMs).toBe(321);
  expect(filterSiteByChanges(site, ['pr-1']).telemetry?.totalCostUsd).toBe(12.5);
});
