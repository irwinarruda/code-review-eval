import { join } from 'node:path';
import type { Votes } from '~/domain/judging/verdict';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class VoteRepository {
  constructor(private readonly paths: Paths) {}

  get(pr: string) {
    return readJson<Votes>(join(this.paths.change(pr), 'votes.json'), {});
  }

  save(pr: string, votes: Votes) {
    writeJson(join(this.paths.change(pr), 'votes.json'), votes);
  }

  removeClusters(pr: string, clusterIds: string[]) {
    if (clusterIds.length === 0) {
      return;
    }
    const votes = this.get(pr);
    let changed = false;
    for (const clusterId of clusterIds) {
      if (clusterId in votes) {
        delete votes[clusterId];
        changed = true;
      }
    }
    if (changed) {
      this.save(pr, votes);
    }
  }

  clear(pr: string, judge?: string) {
    if (!judge) {
      this.save(pr, {});
      return;
    }
    const votes = this.get(pr);
    let changed = false;
    for (const clusterId of Object.keys(votes)) {
      const entry = votes[clusterId];
      if (entry && judge in entry) {
        delete entry[judge];
        if (Object.keys(entry).length === 0) {
          delete votes[clusterId];
        }
        changed = true;
      }
    }
    if (changed) {
      this.save(pr, votes);
    }
  }
}
