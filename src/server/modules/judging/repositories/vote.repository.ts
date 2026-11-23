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
}
