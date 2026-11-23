import type { PullRequest } from '~/domain/dataset/pull-request';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class PullRequestRepository {
  constructor(private readonly paths: Paths) {}

  list() {
    return readJson<PullRequest[]>(this.paths.dataset, []);
  }

  add(pr: PullRequest) {
    writeJson(this.paths.dataset, [...this.list(), pr]);
  }
}
