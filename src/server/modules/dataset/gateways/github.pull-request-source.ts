import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { PullRequestCommit } from '~/domain/dataset/pull-request';
import type {
  PinnedRange,
  PullRequestDescription,
  PullRequestSource,
} from '~/server/modules/dataset/gateways/pull-request-source';
import { repositoryCache } from '~/server/shared/gateways/git.workspace';
import { exec } from '~/server/shared/utils/exec';

type GitHubPullRequest = {
  title: string;
  body?: string;
  base: { sha: string };
  head: { sha: string };
};

type GitHubCommit = {
  sha: string;
  commit: { committer: { date: string } };
};

type GitHubFeedback = {
  created_at?: string;
  submitted_at?: string;
};

type ForcePushGraphResponse = {
  data?: {
    repository?: {
      pullRequest?: {
        timelineItems?: {
          nodes?: ({
            beforeCommit?: { oid?: string; committedDate?: string } | null;
          } | null)[];
        };
      };
    };
  };
};

const ForcePushQuery = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      timelineItems(first: 50, itemTypes: [HEAD_REF_FORCE_PUSHED_EVENT]) {
        nodes {
          ... on HeadRefForcePushedEvent {
            beforeCommit {
              oid
              committedDate
            }
          }
        }
      }
    }
  }
}`;

export class GitHubPullRequestSource implements PullRequestSource {
  constructor(
    private readonly reposDir: string,
    private readonly environment: NodeJS.ProcessEnv
  ) {}

  describe(repo: string, number: number): PullRequestDescription {
    const pull = JSON.parse(this.gh(['api', `repos/${repo}/pulls/${number}`])) as GitHubPullRequest;
    const commits = this.pages<GitHubCommit>(`repos/${repo}/pulls/${number}/commits`);
    const feedback = [
      ...this.pages<GitHubFeedback>(`repos/${repo}/issues/${number}/comments`),
      ...this.pages<GitHubFeedback>(`repos/${repo}/pulls/${number}/comments`),
      ...this.pages<GitHubFeedback>(`repos/${repo}/pulls/${number}/reviews`),
    ];
    return {
      title: pull.title,
      body: pull.body ?? '',
      baseSha: pull.base.sha,
      finalHead: pull.head.sha,
      commits: commits.map((commit) => ({ sha: commit.sha, committedAt: commit.commit.committer.date })),
      historyCommits: this.forcePushHistory(repo, number),
      firstFeedbackAt: feedback
        .map((item) => item.created_at ?? item.submitted_at)
        .filter((date) => date !== undefined)
        .sort()[0],
    };
  }

  pin(repo: string, number: number, head: string, baseSha: string): PinnedRange {
    const cache = repositoryCache(this.reposDir, repo);
    const env = this.environment;
    if (!existsSync(cache)) {
      mkdirSync(dirname(cache), { recursive: true });
      exec('git', ['clone', '--quiet', '--bare', `https://github.com/${repo}.git`, cache], { env });
    }
    exec('git', ['fetch', '--quiet', 'origin', `+refs/pull/${number}/head:refs/eval/pr-${number}`], {
      cwd: cache,
      env,
    });
    if (!this.hasCommit(cache, head)) {
      exec('git', ['fetch', '--quiet', 'origin', `+${head}:refs/eval/pr-${number}-head`], { cwd: cache, env });
    }
    if (!this.hasCommit(cache, baseSha)) {
      exec('git', ['fetch', '--quiet', 'origin', `+${baseSha}:refs/eval/pr-${number}-base`], { cwd: cache, env });
    }
    const base = exec('git', ['merge-base', head, baseSha], { cwd: cache, env });
    const stats = exec('git', ['diff', '--numstat', base, head], { cwd: cache, env })
      .split('\n')
      .map((line) => line.split('\t').map(Number));
    return {
      base,
      additions: stats.reduce((sum, [added = 0]) => sum + (added || 0), 0),
      deletions: stats.reduce((sum, [, deleted = 0]) => sum + (deleted || 0), 0),
    };
  }

  private hasCommit(cache: string, sha: string) {
    try {
      exec('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: cache, env: this.environment });
      return true;
    } catch {
      return false;
    }
  }

  private forcePushHistory(repo: string, number: number): PullRequestCommit[] {
    const [owner = '', name = ''] = repo.split('/');
    if (!owner || !name) {
      return [];
    }
    try {
      const raw = this.gh([
        'api',
        'graphql',
        '-f',
        `query=${ForcePushQuery}`,
        '-F',
        `owner=${owner}`,
        '-F',
        `name=${name}`,
        '-F',
        `number=${number}`,
      ]);
      const parsed = JSON.parse(raw) as ForcePushGraphResponse;
      const nodes = parsed.data?.repository?.pullRequest?.timelineItems?.nodes ?? [];
      return nodes.flatMap((node) => {
        const oid = node?.beforeCommit?.oid;
        const committedDate = node?.beforeCommit?.committedDate;
        return oid && committedDate ? [{ sha: oid, committedAt: committedDate }] : [];
      });
    } catch {
      return [];
    }
  }

  private gh(args: string[]) {
    return exec('gh', args, { env: this.environment });
  }

  private pages<T>(path: string) {
    return (JSON.parse(this.gh(['api', '--paginate', '--slurp', path])) as T[][]).flat();
  }
}
