import type { PullRequestCommit } from '~/domain/dataset/pull-request';

export type PullRequestDescription = {
  title: string;
  body: string;
  baseSha: string;
  finalHead: string;
  commits: PullRequestCommit[];
  historyCommits?: PullRequestCommit[];
  firstFeedbackAt?: string;
};

export type PinnedRange = {
  base: string;
  additions: number;
  deletions: number;
};

export interface PullRequestSource {
  describe(repo: string, number: number): PullRequestDescription;
  pin(repo: string, number: number, head: string, baseSha: string): PinnedRange;
}
