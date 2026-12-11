import { expect, test } from 'bun:test';
import { EfficiencyAxis, efficiencyChart, hasEfficiencyData } from '~/client/modules/results/parsers/EfficiencyChart';
import { effortChart, hasEffortComparison } from '~/client/modules/results/parsers/EffortChart';
import { filterSiteByChanges, togglePullRequestSelection } from '~/client/modules/results/parsers/FilterSite';
import { historyPoints, historySeries, ScoreMetric } from '~/client/modules/results/parsers/HistoryChart';
import {
  IssueOutcome,
  issueOutcomeScale,
  issueOutcomeSummary,
  issueOutcomes,
} from '~/client/modules/results/parsers/IssueOutcomes';
import {
  BestEffort,
  filterScores,
  RankMetric,
  rankScores,
  scoreEfforts,
  scoreHarnesses,
} from '~/client/modules/results/parsers/Leaderboard';
import { councilVerdict, Disputed, votePatterns } from '~/client/modules/results/parsers/Problems';
import type { ChangeDTO, HistoryEntryDTO, ProblemDTO, ScoreDTO, SiteResponseDTO } from '~/contracts/http/results/site';

function score(contestant: string, f1?: number): ScoreDTO {
  return {
    contestant,
    harness: 'claude',
    model: contestant,
    effort: 'high',
    changes: 1,
    runs: 1,
    issues: 1,
    confirmed: 1,
    later: 0,
    rejected: 0,
    unsure: 0,
    findable: 1,
    f1,
  };
}

function entry(at: string, contestants: string[]): HistoryEntryDTO {
  return { at, changes: 1, runs: 1, council: [], scores: contestants.map((contestant) => ({ contestant, f1: 0.5 })) };
}

test('ranks by F1 and leaves a contestant with no score unranked at the end', () => {
  const ranked = rankScores([score('b', 0.4), score('none'), score('a', 0.9)]);
  expect(ranked.map((item) => [item.contestant, item.rank])).toEqual([
    ['a', 1],
    ['b', 2],
    ['none', undefined],
  ]);
});

test('a contestant keeps its chart colour when a new one joins later', () => {
  const before = historySeries([entry('2026-11-13T10:00:00.000Z', ['zeta', 'beta'])]);
  const after = historySeries([
    entry('2026-11-15T10:00:00.000Z', ['alpha', 'zeta', 'beta']),
    entry('2026-11-13T10:00:00.000Z', ['zeta', 'beta']),
  ]);
  expect(after.slice(0, 2)).toEqual(before);
  expect(after[2]?.slug).toBe('alpha');
});

test('labels two snapshots of the same day with their time', () => {
  const points = historyPoints(
    [entry('2026-11-13T10:00:00.000Z', ['a']), entry('2026-11-13T18:30:00.000Z', ['a'])],
    ScoreMetric.F1
  );
  expect(points.map((point) => point.label)).toEqual(['Nov 13, 10:00 UTC', 'Nov 13, 18:30 UTC']);
  expect(points[0]?.values.a).toBe(0.5);
});

const EffortIndex = {
  'opus-high': { harness: 'claude', model: 'opus', effort: 'high' },
  'opus-xhigh': { harness: 'claude', model: 'opus', effort: 'xhigh' },
  'luna-high': { harness: 'codex', model: 'luna', effort: 'high' },
  glm: { harness: 'opencode', model: 'glm', effort: '' },
};

function effortScore(contestant: keyof typeof EffortIndex, f1?: number): ScoreDTO {
  return {
    contestant,
    ...EffortIndex[contestant],
    changes: 1,
    runs: 1,
    issues: 1,
    confirmed: 1,
    later: 0,
    rejected: 0,
    unsure: 0,
    findable: 1,
    f1,
  };
}

test('two efforts of one model share a colour and differ by line style', () => {
  const series = historySeries(
    [entry('2026-11-13T10:00:00.000Z', ['opus-high', 'opus-xhigh', 'luna-high'])],
    EffortIndex
  );
  const [lunaHigh, opusHigh, opusXhigh] = series;
  expect(opusHigh?.color).toBe(opusXhigh?.color);
  expect(opusHigh?.color).not.toBe(lunaHigh?.color);
  expect(opusHigh?.dash).toBeUndefined();
  expect(opusXhigh?.dash).toBeDefined();
});

test('the effort chart draws one line per model across its efforts, lowest first', () => {
  const scores = [effortScore('opus-xhigh', 0.8), effortScore('opus-high', 0.7), effortScore('luna-high', 0.6)];
  const data = effortChart(scores, [], EffortIndex, ScoreMetric.F1);
  expect(data.points.map((point) => point.effort)).toEqual(['high', 'xhigh']);
  expect(data.series.map((item) => [item.model, item.efforts])).toEqual([
    ['opus', 2],
    ['luna', 1],
  ]);
  expect(data.points[0]?.values).toEqual({ 'claude:opus': 0.7, 'codex:luna': 0.6 });
  expect(hasEffortComparison(data)).toBe(true);
});

test('a model keeps the colour it has in the history chart, and a model without efforts is left out', () => {
  const history = [entry('2026-11-13T10:00:00.000Z', ['luna-high', 'opus-high'])];
  const scores = [effortScore('opus-high', 0.7), effortScore('luna-high', 0.6), effortScore('glm', 0.5)];
  const data = effortChart(scores, history, EffortIndex, ScoreMetric.F1);
  const inHistory = historySeries(history, EffortIndex);
  expect(data.series.map((item) => item.model)).toEqual(['opus', 'luna']);
  expect(data.series.find((item) => item.model === 'opus')?.color).toBe(
    inHistory.find((item) => item.slug === 'opus-high')?.color
  );
  expect(hasEffortComparison(data)).toBe(false);
});

test('efficiency chart computes the Pareto frontier across time, tokens, and cost', () => {
  const scores: ScoreDTO[] = [
    { ...effortScore('opus-high', 0.8), minutesPerRun: 5, totalTokensPerRun: 120_000, costUsdPerRun: 1.5 },
    { ...effortScore('opus-xhigh', 0.9), minutesPerRun: 10, totalTokensPerRun: 240_000, costUsdPerRun: 3.0 },
    { ...effortScore('luna-high', 0.7), minutesPerRun: 8, totalTokensPerRun: 200_000, costUsdPerRun: 2.0 },
    { ...effortScore('glm', 0.6), minutesPerRun: 2, totalTokensPerRun: 50_000, costUsdPerRun: 0.2 },
  ];
  expect(hasEfficiencyData(scores)).toBe(true);
  const byCost = efficiencyChart(scores, [], EffortIndex, ScoreMetric.F1, EfficiencyAxis.Cost);
  expect(byCost.frontier.map((point) => point.contestant)).toEqual(['glm', 'opus-high', 'opus-xhigh']);
  expect(byCost.points.find((point) => point.contestant === 'luna-high')?.isFrontier).toBe(false);
  const byTime = efficiencyChart(scores, [], EffortIndex, ScoreMetric.F1, EfficiencyAxis.Time);
  expect(byTime.frontier.map((point) => point.contestant)).toEqual(['glm', 'opus-high', 'opus-xhigh']);
  const byTokens = efficiencyChart(scores, [], EffortIndex, ScoreMetric.F1, EfficiencyAxis.Tokens);
  expect(byTokens.frontier.map((point) => point.contestant)).toEqual(['glm', 'opus-high', 'opus-xhigh']);
});

test('pull request filter isolates a single PR or merges a selected subset with recomputed scores', () => {
  expect(togglePullRequestSelection([], ['pr-1', 'pr-2', 'pr-3'], 'pr-1')).toEqual(['pr-1']);
  expect(togglePullRequestSelection(['pr-1'], ['pr-1', 'pr-2', 'pr-3'], 'pr-2')).toEqual(['pr-1', 'pr-2']);
  expect(togglePullRequestSelection(['pr-1', 'pr-2'], ['pr-1', 'pr-2', 'pr-3'], 'pr-3')).toEqual([]);
  expect(togglePullRequestSelection(['pr-1'], ['pr-1', 'pr-2', 'pr-3'], 'pr-1')).toEqual([]);

  const site: SiteResponseDTO = {
    benchmarkVersion: 'v1',
    generatedAt: '2026-11-22T20:00:00.000Z',
    council: ['j1', 'j2'],
    agents: [
      { slug: 'opus-high', harness: 'claude', model: 'opus', effort: 'high' },
      { slug: 'luna-high', harness: 'codex', model: 'luna', effort: 'high' },
      { slug: 'j1', harness: 'claude', model: 'j1', effort: 'xhigh' },
      { slug: 'j2', harness: 'agy', model: 'j2', effort: 'xhigh' },
    ],
    problems: 2,
    unanimous: 1,
    scores: [],
    history: [],
    judges: [],
    changes: [
      {
        id: 'pr-1',
        repo: 'owner/a',
        number: 1,
        title: 'PR 1',
        url: 'https://github.com/owner/a/pull/1',
        additions: 10,
        deletions: 2,
        problems: [
          {
            id: 'c1',
            title: 'Bug 1',
            severity: 'High',
            where: 'a.ts:1',
            scenario: '',
            why: '',
            verdict: 'fix',
            votes: [
              { judge: 'j1', verdict: 'fix', evidence: 'ok' },
              { judge: 'j2', verdict: 'fix', evidence: 'ok' },
            ],
            foundBy: ['opus-high'],
          },
        ],
        runs: [
          {
            contestant: 'opus-high',
            trial: 1,
            issues: 1,
            confirmed: 1,
            findings: ['c1'],
            isScored: true,
            flags: [],
            startedAt: '2026-11-22T10:00:00.000Z',
            durationMs: 60_000,
            costUsd: 1.0,
          },
          {
            contestant: 'luna-high',
            trial: 1,
            issues: 0,
            confirmed: 0,
            findings: [],
            isScored: true,
            flags: [],
            startedAt: '2026-11-22T10:00:00.000Z',
            durationMs: 30_000,
            costUsd: 0.5,
          },
        ],
      },
      {
        id: 'pr-2',
        repo: 'owner/a',
        number: 2,
        title: 'PR 2',
        url: 'https://github.com/owner/a/pull/2',
        additions: 20,
        deletions: 5,
        problems: [
          {
            id: 'c2',
            title: 'Bug 2',
            severity: 'High',
            where: 'b.ts:2',
            scenario: '',
            why: '',
            verdict: 'fix',
            votes: [
              { judge: 'j1', verdict: 'fix', evidence: 'ok' },
              { judge: 'j2', verdict: 'fix', evidence: 'ok' },
            ],
            foundBy: ['luna-high'],
          },
        ],
        runs: [
          {
            contestant: 'luna-high',
            trial: 1,
            issues: 1,
            confirmed: 1,
            findings: ['c2'],
            isScored: true,
            flags: [],
            startedAt: '2026-11-22T11:00:00.000Z',
            durationMs: 120_000,
            costUsd: 0.8,
          },
        ],
      },
    ],
  };

  const onlyPr1 = filterSiteByChanges(site, ['pr-1']);
  expect(onlyPr1.changes.map((change) => change.id)).toEqual(['pr-1']);
  expect(onlyPr1.problems).toBe(1);
  expect(onlyPr1.scores.find((row) => row.contestant === 'opus-high')).toMatchObject({
    precision: 1,
    recall: 1,
    f1: 1,
    costUsdPerRun: 1.0,
  });
  expect(onlyPr1.scores.find((row) => row.contestant === 'luna-high')).toMatchObject({
    recall: 0,
    costUsdPerRun: 0.5,
  });

  const onlyPr2 = filterSiteByChanges(site, ['pr-2']);
  expect(onlyPr2.scores.map((row) => [row.contestant, row.f1])).toEqual([['luna-high', 1]]);
});

test('the issue bar splits every raised issue by what the council decided, and what is left over was repeated', () => {
  const outcomes = issueOutcomes({
    ...score('noisy'),
    runs: 2,
    issues: 12,
    confirmed: 6,
    later: 1,
    rejected: 0,
    unsure: 4,
    findable: 16,
  });
  expect(outcomes.segments.map((segment) => [segment.outcome, segment.count, segment.perRun])).toEqual([
    [IssueOutcome.Confirmed, 6, 3],
    [IssueOutcome.Disputed, 4, 2],
    [IssueOutcome.Later, 1, 0.5],
    [IssueOutcome.Repeated, 1, 0.5],
  ]);
  expect(outcomes.issuesPerRun).toBe(6);
  expect(outcomes.findablePerRun).toBe(8);
  expect(issueOutcomeSummary(outcomes)).toBe('6 confirmed · 4 disputed · 1 later · 1 repeated');
});

test('every issue bar shares one scale, wide enough for the noisiest contestant and for the problems to find', () => {
  const quiet = { ...score('quiet'), issues: 2, confirmed: 2, findable: 8 };
  const noisy = { ...score('noisy'), issues: 12, confirmed: 7, unsure: 5, findable: 8 };
  expect(issueOutcomeScale([quiet])).toBe(8);
  expect(issueOutcomeScale([quiet, noisy])).toBe(12);
});

function problem(id: string, verdict: string, votes: string[]): ProblemDTO {
  return {
    id,
    title: id,
    severity: 'High',
    where: '',
    scenario: '',
    why: '',
    verdict,
    votes: votes.map((vote, index) => ({ judge: `j${index + 1}`, verdict: vote, evidence: '' })),
    foundBy: [],
  };
}

test('a problem the judges split on is disputed, and one they both could not settle stays unsure', () => {
  expect(councilVerdict(problem('c1', 'unsure', ['later', 'fix']))).toBe(Disputed);
  expect(councilVerdict(problem('c2', 'unsure', ['unsure', 'unsure']))).toBe('unsure');
  expect(councilVerdict(problem('c3', 'fix', ['fix', 'fix']))).toBe('fix');
});

test('the council panel counts the problems behind each way the judges voted together, most common first', () => {
  const change: ChangeDTO = {
    id: 'pr-1',
    repo: 'owner/a',
    number: 1,
    title: 'PR 1',
    url: '',
    additions: 0,
    deletions: 0,
    runs: [],
    problems: [
      problem('c1', 'unsure', ['later', 'fix']),
      problem('c2', 'fix', ['fix', 'fix']),
      problem('c3', 'unsure', ['later', 'fix']),
      problem('c4', 'unsure', ['later']),
    ],
  };
  expect(votePatterns([change], ['j1', 'j2'])).toEqual([
    { votes: ['later', 'fix'], verdict: Disputed, problems: 2 },
    { votes: ['fix', 'fix'], verdict: 'fix', problems: 1 },
  ]);
});

test('a snapshot scored under an older rule, with no value for the metric, is left off that chart', () => {
  const history: HistoryEntryDTO[] = [
    { at: '2026-11-24T10:00:00.000Z', changes: 1, runs: 1, council: [], scores: [{ contestant: 'a', recall: 0.5 }] },
    {
      at: '2026-12-10T10:00:00.000Z',
      changes: 1,
      runs: 1,
      council: [],
      scores: [{ contestant: 'a', precision: 0.6, recall: 0.5, f1: 0.55 }],
    },
  ];
  expect(historyPoints(history, ScoreMetric.F1).map((point) => point.at)).toEqual(['2026-12-10T10:00:00.000Z']);
  expect(historyPoints(history, ScoreMetric.Recall)).toHaveLength(2);
});

test('the leaderboard can rank by what a run costs, cheapest first, with an unknown cost left unranked at the end', () => {
  const ranked = rankScores(
    [
      { ...score('pricey', 0.9), costUsdPerRun: 6 },
      { ...score('unknown', 0.8) },
      { ...score('cheap', 0.4), costUsdPerRun: 0.3 },
    ],
    RankMetric.Cost
  );
  expect(ranked.map((item) => [item.contestant, item.rank])).toEqual([
    ['cheap', 1],
    ['pricey', 2],
    ['unknown', undefined],
  ]);
});

test('ranking by precision breaks a tie with the better F1', () => {
  const ranked = rankScores(
    [
      { ...score('careful', 0.6), precision: 1 },
      { ...score('thorough', 0.8), precision: 1 },
      { ...score('noisy', 0.9), precision: 0.5 },
    ],
    RankMetric.Precision
  );
  expect(ranked.map((item) => item.contestant)).toEqual(['thorough', 'careful', 'noisy']);
});

test('the leaderboard narrows to one CLI or one effort, and offers only the ones that have scores', () => {
  const scores = [
    { ...score('opus-high'), harness: 'claude', effort: 'high' },
    { ...score('opus-low'), harness: 'claude', effort: 'low' },
    { ...score('sol-high'), harness: 'codex', effort: 'high' },
  ];
  expect(scoreHarnesses(scores)).toEqual(['claude', 'codex']);
  expect(scoreEfforts(scores)).toEqual(['low', 'high']);
  expect(filterScores(scores, { harness: 'claude', effort: 'high' }).map((item) => item.contestant)).toEqual([
    'opus-high',
  ]);
  expect(filterScores(scores, {})).toHaveLength(3);
});

test('best effort per model keeps one row per model: its highest F1, and the lower effort on a tie', () => {
  const scores = [
    { ...score('opus-xhigh', 0.6), model: 'opus', effort: 'xhigh' },
    { ...score('opus-high', 0.8), model: 'opus', effort: 'high' },
    { ...score('sol-high', 0.7), harness: 'codex', model: 'sol', effort: 'high' },
    { ...score('sol-low', 0.7), harness: 'codex', model: 'sol', effort: 'low' },
  ];
  expect(filterScores(scores, { effort: BestEffort }).map((item) => item.contestant)).toEqual(['opus-high', 'sol-low']);
  expect(filterScores(scores, { harness: 'codex', effort: BestEffort }).map((item) => item.contestant)).toEqual([
    'sol-low',
  ]);
});
