import {
  lastUnreviewedCommit,
  type PullRequest,
  pullRequestId,
  sanitizePullRequestBody,
} from '~/domain/dataset/pull-request';
import type { PullRequestSource } from '~/server/modules/dataset/gateways/pull-request-source';
import type { PullRequestRepository } from '~/server/modules/dataset/repositories/pull-request.repository';
import { ConflictException, NotFoundException } from '~/server/shared/errors/application-errors';

export class DatasetService {
  constructor(
    private readonly pullRequests: PullRequestRepository,
    private readonly source: PullRequestSource
  ) {}

  list() {
    return this.pullRequests.list();
  }

  get(ids: string[]) {
    const all = this.pullRequests.list();
    return ids.map((id) => {
      const pr = all.find((candidate) => candidate.id === id);
      if (!pr) {
        throw new NotFoundException(`No pull request "${id}" in the dataset`);
      }
      return pr;
    });
  }

  add(repo: string, number: number) {
    const id = pullRequestId(repo, number);
    if (this.pullRequests.list().some((pr) => pr.id === id)) {
      throw new ConflictException(`${id} is already in the dataset`);
    }
    const description = this.source.describe(repo, number);
    const pinned = lastUnreviewedCommit(
      description.commits,
      description.firstFeedbackAt,
      description.historyCommits,
      description.finalHead
    );
    const range = this.source.pin(repo, number, pinned.head, description.baseSha);
    const pr: PullRequest = {
      id,
      repo,
      number,
      title: description.title,
      body: sanitizePullRequestBody(description.body),
      base: range.base,
      head: pinned.head,
      finalHead: description.finalHead,
      pinSource: pinned.pinSource,
      additions: range.additions,
      deletions: range.deletions,
    };
    this.pullRequests.add(pr);
    return {
      pr,
      commits: description.commits.length,
      commitsKept: pinned.kept,
      pinSource: pinned.pinSource,
      firstFeedbackAt: description.firstFeedbackAt,
    };
  }
}
