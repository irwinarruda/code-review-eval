import type { Cluster } from '~/domain/judging/cluster';
import { majority, Verdict, type Votes } from '~/domain/judging/verdict';
import type { Run } from '~/domain/reviews/run';
import { ValidationException } from '~/domain/shared/domain-errors';

export type ScoredPullRequest = {
  id: string;
  runs: Run[];
  clusters: Cluster[];
  votes: Votes;
};

export type Tally = {
  runs: number;
  issues: number;
  confirmed: number;
  later: number;
  rejected: number;
  unsure: number;
  found: number;
  findable: number;
};

export type Interval = [number, number];

export type Score = Tally & {
  contestant: string;
  pullRequests: number;
  precision: number;
  recall: number;
  f1: number;
  precisionInterval: Interval;
  recallInterval: Interval;
};

const BootstrapSamples = 2000;

export function isClustered(pr: ScoredPullRequest) {
  const clustered = new Set(pr.clusters.flatMap((cluster) => cluster.findings));
  return pr.runs.every((run) => run.findings.every((finding) => clustered.has(finding.id)));
}

function isVoted(pr: ScoredPullRequest, cluster: Cluster, council: string[]) {
  return council.every((judge) => pr.votes[cluster.id]?.[judge] !== undefined);
}

export function isJudged(pr: ScoredPullRequest, council: string[]) {
  return isClustered(pr) && pr.clusters.every((cluster) => isVoted(pr, cluster, council));
}

export function judgedSoFar(pr: ScoredPullRequest, council: string[]): ScoredPullRequest {
  const clusters = pr.clusters.filter((cluster) => isVoted(pr, cluster, council));
  if (clusters.length === 0 && !isJudged(pr, council)) {
    return { ...pr, runs: [], clusters };
  }
  const judged = new Set(clusters.flatMap((cluster) => cluster.findings));
  return { ...pr, clusters, runs: pr.runs.filter((run) => run.findings.every((finding) => judged.has(finding.id))) };
}

export function clusterVerdicts(pr: ScoredPullRequest, council: string[]) {
  const verdicts = new Map<string, Verdict>();
  for (const cluster of pr.clusters) {
    const votes = council.map((judge) => pr.votes[cluster.id]?.[judge]?.verdict);
    if (votes.some((vote) => vote === undefined)) {
      throw new ValidationException(`${pr.id}: cluster ${cluster.id} is missing a council vote. Run "judge" first.`);
    }
    verdicts.set(cluster.id, majority(votes as Verdict[]));
  }
  return verdicts;
}

function emptyTally(): Tally {
  return { runs: 0, issues: 0, confirmed: 0, later: 0, rejected: 0, unsure: 0, found: 0, findable: 0 };
}

function tallyPullRequest(pr: ScoredPullRequest, contestant: string, council: string[]) {
  const verdicts = clusterVerdicts(pr, council);
  const clusterOf = new Map(pr.clusters.flatMap((cluster) => cluster.findings.map((id) => [id, cluster.id] as const)));
  const findable = [...verdicts.values()].filter((verdict) => verdict === Verdict.Fix).length;
  const tally = emptyTally();
  for (const run of pr.runs.filter((run) => run.contestant === contestant)) {
    const found = new Set<string>();
    tally.runs += 1;
    tally.findable += findable;
    for (const finding of run.findings) {
      const cluster = clusterOf.get(finding.id);
      if (!cluster) {
        throw new ValidationException(`${pr.id}: finding ${finding.id} is in no cluster. Run "cluster" first.`);
      }
      const verdict = verdicts.get(cluster);
      tally.issues += 1;
      if (verdict === Verdict.Fix && !found.has(cluster)) {
        found.add(cluster);
        tally.confirmed += 1;
      } else if (verdict === Verdict.Later) {
        tally.later += 1;
      } else if (verdict === Verdict.Reject) {
        tally.rejected += 1;
      } else if (verdict === Verdict.Unsure) {
        tally.unsure += 1;
      }
    }
    tally.found += found.size;
  }
  return tally;
}

function sum(tallies: Tally[]) {
  const total = emptyTally();
  for (const tally of tallies) {
    for (const key of Object.keys(total) as (keyof Tally)[]) {
      total[key] += tally[key];
    }
  }
  return total;
}

function ratio(numerator: number, denominator: number) {
  return denominator === 0 ? Number.NaN : numerator / denominator;
}

function precision(tally: Tally) {
  return ratio(tally.confirmed, tally.issues);
}

function recall(tally: Tally) {
  return ratio(tally.found, tally.findable);
}

function seededRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function interval(tallies: Tally[], metric: (tally: Tally) => number): Interval {
  if (tallies.length < 2) {
    return [Number.NaN, Number.NaN];
  }
  const random = seededRandom(1);
  const samples: number[] = [];
  for (let sample = 0; sample < BootstrapSamples; sample++) {
    const resampled = tallies.map(() => tallies[Math.floor(random() * tallies.length)] as Tally);
    const value = metric(sum(resampled));
    if (!Number.isNaN(value)) {
      samples.push(value);
    }
  }
  samples.sort((a, b) => a - b);
  return [
    samples[Math.floor(samples.length * 0.025)] ?? Number.NaN,
    samples[Math.floor(samples.length * 0.975)] ?? Number.NaN,
  ];
}

export function score(prs: ScoredPullRequest[], council: string[]) {
  const contestants = [...new Set(prs.flatMap((pr) => pr.runs.map((run) => run.contestant)))].sort();
  return contestants.map((contestant): Score => {
    const tallies = prs.map((pr) => tallyPullRequest(pr, contestant, council)).filter((tally) => tally.runs > 0);
    const total = sum(tallies);
    const p = precision(total);
    const r = recall(total);
    return {
      contestant,
      pullRequests: tallies.length,
      ...total,
      precision: p,
      recall: r,
      f1: ratio(2 * p * r, p + r),
      precisionInterval: interval(tallies, precision),
      recallInterval: interval(tallies, recall),
    };
  });
}

export function judgeAgreement(prs: ScoredPullRequest[], council: string[]) {
  const clusters = prs.flatMap((pr) => pr.clusters.map((cluster) => pr.votes[cluster.id] ?? {}));
  const unanimous = clusters.filter((votes) => new Set(council.map((judge) => votes[judge]?.verdict)).size === 1);
  const fixRate = council.map((judge) => ({
    judge,
    fixRate: ratio(clusters.filter((votes) => votes[judge]?.verdict === Verdict.Fix).length, clusters.length),
  }));
  return { clusters: clusters.length, unanimous: ratio(unanimous.length, clusters.length), fixRate };
}

export function judgeByContestant(prs: ScoredPullRequest[], council: string[]) {
  const contestants = [...new Set(prs.flatMap((pr) => pr.runs.map((run) => run.contestant)))].sort();
  return contestants.map((contestant) => {
    const votes = prs.flatMap((pr) => {
      const clusterOf = new Map(
        pr.clusters.flatMap((cluster) => cluster.findings.map((id) => [id, cluster.id] as const))
      );
      return pr.runs
        .filter((run) => run.contestant === contestant)
        .flatMap((run) => run.findings.map((finding) => pr.votes[clusterOf.get(finding.id) ?? ''] ?? {}));
    });
    const fixRates = council.map((judge) =>
      ratio(votes.filter((vote) => vote[judge]?.verdict === Verdict.Fix).length, votes.length)
    );
    return { contestant, fixRates };
  });
}
