import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Job } from '~/domain/bench/job';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class JobRepository {
  constructor(private readonly paths: Paths) {}

  find(id: string) {
    return readJson<Job | undefined>(join(this.paths.jobs, `${id}.json`), undefined);
  }

  list() {
    if (!existsSync(this.paths.jobs)) {
      return [];
    }
    return readdirSync(this.paths.jobs)
      .filter((file) => file.endsWith('.json'))
      .map((file) => readJson<Job | undefined>(join(this.paths.jobs, file), undefined))
      .filter((job) => job !== undefined)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  save(job: Job) {
    writeJson(join(this.paths.jobs, `${job.id}.json`), job);
  }
}
