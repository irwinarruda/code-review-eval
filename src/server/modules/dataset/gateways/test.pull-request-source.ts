import type {
  PinnedRange,
  PullRequestDescription,
  PullRequestSource,
} from '~/server/modules/dataset/gateways/pull-request-source';

export class TestPullRequestSource implements PullRequestSource {
  description: PullRequestDescription = {
    title: 'feat: a change',
    body: 'What the change does.',
    baseSha: 'base-sha',
    finalHead: 'c3',
    commits: [
      { sha: 'c1', committedAt: '2026-01-01T10:00:00Z' },
      { sha: 'c2', committedAt: '2026-01-01T11:00:00Z' },
      { sha: 'c3', committedAt: '2026-01-02T09:00:00Z' },
    ],
    firstFeedbackAt: '2026-01-01T12:00:00Z',
  };
  readonly pinned: string[] = [];

  describe() {
    return this.description;
  }

  pin(_repo: string, _number: number, head: string): PinnedRange {
    this.pinned.push(head);
    return { base: 'merge-base', additions: 10, deletions: 2 };
  }
}
