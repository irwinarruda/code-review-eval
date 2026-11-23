import { ValidationException } from '~/domain/shared/domain-errors';
import type { ValueOf } from '~/domain/shared/value-of';

export const PinSource = {
  PreFeedback: 'pre-feedback',
  ForcePushHistory: 'force-push-history',
  FinalHead: 'final-head',
} as const;
export type PinSource = ValueOf<typeof PinSource>;

export type PullRequest = {
  id: string;
  repo: string;
  number: number;
  title: string;
  body: string;
  base: string;
  head: string;
  finalHead: string;
  pinSource?: PinSource;
  additions: number;
  deletions: number;
};

export type PullRequestCommit = {
  sha: string;
  committedAt: string;
};

const RepositoryName = /^[\w.-]+\/[\w.-]+$/;
const AutoCommentBlock =
  /<!--\s*This is an auto-generated comment:[\s\S]*?<!--\s*end of auto-generated comment:[\s\S]*?-->/gi;

export function sanitizePullRequestBody(body: string) {
  return body.replace(AutoCommentBlock, '').trim();
}

export function pullRequestId(repo: string, number: number) {
  if (!RepositoryName.test(repo) || !Number.isInteger(number) || number < 1) {
    throw new ValidationException(`"${repo}#${number}" is not a pull request`);
  }
  return `${repo.split('/')[1]}-${number}`;
}

export function lastUnreviewedCommit(
  commits: PullRequestCommit[],
  firstFeedbackAt?: string,
  historyCommits: PullRequestCommit[] = [],
  finalHead?: string
): { head: string; kept: number; pinSource: PinSource } {
  const unreviewed = firstFeedbackAt ? commits.filter((commit) => commit.committedAt <= firstFeedbackAt) : commits;
  const direct = unreviewed.at(-1);
  if (direct) {
    return { head: direct.sha, kept: unreviewed.length, pinSource: PinSource.PreFeedback };
  }
  if (firstFeedbackAt) {
    const recovered = [...historyCommits]
      .filter((commit) => commit.committedAt <= firstFeedbackAt)
      .sort((first, second) => first.committedAt.localeCompare(second.committedAt));
    const preForcePush = recovered.at(-1);
    if (preForcePush) {
      return { head: preForcePush.sha, kept: recovered.length, pinSource: PinSource.ForcePushHistory };
    }
  }
  const fallback = commits.at(-1)?.sha ?? finalHead;
  if (!fallback) {
    throw new ValidationException('Pull request has no commits to pin');
  }
  return { head: fallback, kept: commits.length, pinSource: PinSource.FinalHead };
}
