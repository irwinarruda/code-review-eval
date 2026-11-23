import type { Cluster } from '~/domain/judging/cluster';
import { ValidationException } from '~/domain/shared/domain-errors';
import type { ValueOf } from '~/domain/shared/value-of';

export const Verdict = {
  Fix: 'fix',
  Later: 'later',
  Reject: 'reject',
  Unsure: 'unsure',
} as const;
export type Verdict = ValueOf<typeof Verdict>;

export type Vote = {
  verdict: Verdict;
  evidence: string;
};

export type Votes = Record<string, Record<string, Vote>>;

type WrittenVerdict = {
  id: string;
  verdict: string;
  evidence?: unknown;
};

export function majority(votes: Verdict[]) {
  const counts = new Map<Verdict, number>();
  for (const vote of votes) {
    counts.set(vote, (counts.get(vote) ?? 0) + 1);
  }
  const winner = [...counts].find(([, count]) => count > votes.length / 2);
  return winner ? winner[0] : Verdict.Unsure;
}

export function parseVerdicts(text: string, clusters: Cluster[]) {
  const written = JSON.parse(text) as WrittenVerdict[];
  const votes = new Map<string, Vote>();
  for (const item of written) {
    const verdict = Object.values(Verdict).find((value) => value === item.verdict);
    if (!verdict) {
      throw new ValidationException(`verdicts.json has an unknown verdict for ${item.id}: ${item.verdict}`);
    }
    votes.set(item.id, { verdict, evidence: String(item.evidence ?? '') });
  }
  const isMissing = clusters.some((cluster) => !votes.has(cluster.id));
  if (isMissing || votes.size !== clusters.length) {
    throw new ValidationException('verdicts.json does not cover every finding exactly once');
  }
  return votes;
}
