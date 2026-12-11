import { expect, test } from 'bun:test';
import { applyAssignments, type Cluster, clusterReports, removeFindingsFromClusters } from '~/domain/judging/cluster';
import { majority, parseVerdicts, Verdict } from '~/domain/judging/verdict';
import { score } from '~/domain/results/score';
import { Harness } from '~/domain/reviews/agent';
import type { Finding, Issue } from '~/domain/reviews/review';
import { detectFailureReason, isFailedReview, isRateLimitText } from '~/domain/reviews/run';

function issue(title: string): Issue {
  return { title, severity: 'High', origin: '', scenario: '', where: '', why: '', fix: '' };
}

test('a verdict needs more than half of the council, enforcing unanimity for two judges', () => {
  expect(majority([Verdict.Fix, Verdict.Fix, Verdict.Reject])).toBe(Verdict.Fix);
  expect(majority([Verdict.Fix, Verdict.Later, Verdict.Reject])).toBe(Verdict.Unsure);
  expect(majority([Verdict.Fix, Verdict.Fix])).toBe(Verdict.Fix);
  expect(majority([Verdict.Reject, Verdict.Reject])).toBe(Verdict.Reject);
  expect(majority([Verdict.Fix, Verdict.Reject])).toBe(Verdict.Unsure);
  expect(majority([Verdict.Fix, Verdict.Later])).toBe(Verdict.Unsure);
});

test('an issue the council splits on is not confirmed, so it lowers precision and stays out of recall', () => {
  const council = ['judge-a', 'judge-b'];
  const clusters: Cluster[] = [
    { id: 'c1', findings: ['a.1.1'], representative: issue('real bug') },
    { id: 'c2', findings: ['a.1.2'], representative: issue('split bug') },
    { id: 'c3', findings: ['a.1.3'], representative: issue('false alarm') },
  ];
  const votes = {
    c1: { 'judge-a': { verdict: Verdict.Fix, evidence: '' }, 'judge-b': { verdict: Verdict.Fix, evidence: '' } },
    c2: { 'judge-a': { verdict: Verdict.Fix, evidence: '' }, 'judge-b': { verdict: Verdict.Reject, evidence: '' } },
    c3: { 'judge-a': { verdict: Verdict.Reject, evidence: '' }, 'judge-b': { verdict: Verdict.Reject, evidence: '' } },
  };
  const [row] = score(
    [
      {
        id: 'pr-1',
        clusters,
        votes,
        runs: [
          {
            pr: 'pr-1',
            contestant: 'a',
            agent: { harness: Harness.Claude, model: 'a', effort: 'high' },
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
            findings: [
              { id: 'a.1.1', ...issue('real bug') },
              { id: 'a.1.2', ...issue('split bug') },
              { id: 'a.1.3', ...issue('false alarm') },
            ],
          },
        ],
      },
    ],
    council
  );
  expect(row?.confirmed).toBe(1);
  expect(row?.rejected).toBe(1);
  expect(row?.unsure).toBe(1);
  expect(row?.precision).toBe(1 / 3);
  expect(row?.recall).toBe(1);
  expect(row?.findable).toBe(1);
});

test('new findings join a known problem or open a new one and retain all anonymized variants', () => {
  const clusters: Cluster[] = [{ id: 'c1', findings: ['a.1.1'], representative: issue('one') }];
  const findings = new Map<string, Finding>([
    ['f1', { id: 'b.1.1', ...issue('one again') }],
    ['f2', { id: 'b.1.2', ...issue('two') }],
    ['f3', { id: 'c.1.1', ...issue('two again') }],
  ]);
  const result = applyAssignments(clusters, findings, [
    { finding: 'f1', cluster: 'c1' },
    { finding: 'f2', cluster: 'new-a' },
    { finding: 'f3', cluster: 'new-a' },
  ]);
  expect(result.map((cluster) => [cluster.id, cluster.findings])).toEqual([
    ['c1', ['a.1.1', 'b.1.1']],
    ['c2', ['b.1.2', 'c.1.1']],
  ]);
  expect(clusterReports(result[0]!).map((item) => item.title)).toEqual(['one', 'one again']);
  expect(clusterReports(result[1]!).map((item) => item.title)).toEqual(['two', 'two again']);
  expect(() => applyAssignments(clusters, findings, [{ finding: 'f1', cluster: 'c1' }])).toThrow('exactly once');
});

test('verdicts must cover every finding with a known verdict', () => {
  const clusters: Cluster[] = [{ id: 'c1', findings: [], representative: issue('one') }];
  expect(parseVerdicts('[{"id":"c1","verdict":"fix","evidence":"a.ts:1"}]', clusters).get('c1')?.verdict).toBe('fix');
  expect(() => parseVerdicts('[]', clusters)).toThrow('exactly once');
  expect(() => parseVerdicts('[{"id":"c1","verdict":"maybe"}]', clusters)).toThrow('unknown verdict');
});

test('removing findings prunes orphan clusters, updates representatives, and avoids id collisions on re-cluster', () => {
  const clusters: Cluster[] = [
    { id: 'c1', findings: ['a.1.1'], representative: issue('only-a'), variants: [issue('only-a')] },
    {
      id: 'c2',
      findings: ['a.1.2', 'b.1.1'],
      representative: issue('a-version'),
      variants: [issue('a-version'), issue('b-version')],
    },
  ];
  const { clusters: pruned, removedClusterIds } = removeFindingsFromClusters(clusters, new Set(['a.1.1', 'a.1.2']));
  expect(removedClusterIds).toEqual(['c1']);
  expect(pruned).toEqual([
    { id: 'c2', findings: ['b.1.1'], representative: issue('b-version'), variants: [issue('b-version')] },
  ]);
  const findings = new Map<string, Finding>([['f1', { id: 'c.1.1', ...issue('fresh') }]]);
  const reassigned = applyAssignments(pruned, findings, [{ finding: 'f1', cluster: 'new-1' }]);
  expect(reassigned.map((cluster) => cluster.id)).toEqual(['c2', 'c3']);
});

test('detects quota/rate-limit, auth, and non-zero exit failures', () => {
  const rateLimit = detectFailureReason(1, 'Error 429: 5-hour usage limit reached, try again later');
  expect(rateLimit).toContain('Rate limit or quota reached');
  expect(isRateLimitText(rateLimit)).toBe(true);
  expect(detectFailureReason(1, 'HTTP 401 unauthorized: login expired')).toContain('Authentication required');
  expect(detectFailureReason(2, 'unexpected crash')).toBe('Exited with code 2: unexpected crash');
  expect(detectFailureReason(0, '')).toBeUndefined();
  expect(isFailedReview({ exitCode: 0 })).toBe(false);
  expect(isFailedReview({ exitCode: 1 })).toBe(true);
  expect(isFailedReview({ exitCode: 0, formatError: 'missing section' })).toBe(true);
  expect(isFailedReview({ exitCode: 0, failureReason: 'Rate limit or quota reached' })).toBe(true);
});
