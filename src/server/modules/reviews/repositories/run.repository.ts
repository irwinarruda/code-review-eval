import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Run } from '~/domain/reviews/run';
import type { Step } from '~/domain/reviews/thread';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class RunRepository {
  constructor(private readonly paths: Paths) {}

  find(pr: string, contestant: string, trial: number) {
    return readJson<Run | undefined>(join(this.paths.run(pr, contestant, trial), 'run.json'), undefined);
  }

  list(pr: string) {
    const runsDir = join(this.paths.change(pr), 'runs');
    if (!existsSync(runsDir)) {
      return [];
    }
    return readdirSync(runsDir)
      .flatMap((contestant) => readdirSync(join(runsDir, contestant)).map((trial) => join(runsDir, contestant, trial)))
      .filter((dir) => existsSync(join(dir, 'run.json')))
      .map((dir) => JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')) as Run);
  }

  save(run: Run) {
    writeJson(join(this.paths.run(run.pr, run.contestant, run.trial), 'run.json'), run);
  }

  remove(pr: string, contestant: string, trial: number) {
    const dir = this.paths.run(pr, contestant, trial);
    if (existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  transcriptPath(pr: string, contestant: string, trial: number) {
    return join(this.paths.run(pr, contestant, trial), 'transcript.jsonl');
  }

  inspectionTranscriptPath(pr: string, contestant: string, trial: number) {
    return join(this.paths.run(pr, contestant, trial), 'inspection.jsonl');
  }

  saveReview(run: Run, markdown: string) {
    const dir = this.paths.run(run.pr, run.contestant, run.trial);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'review.md'), markdown);
  }

  readReview(run: Run) {
    const path = join(this.paths.run(run.pr, run.contestant, run.trial), 'review.md');
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  }

  saveThread(run: Run, steps: Step[]) {
    writeJson(join(this.paths.run(run.pr, run.contestant, run.trial), 'thread.json'), steps);
  }

  readThread(run: Run) {
    return readJson<Step[]>(join(this.paths.run(run.pr, run.contestant, run.trial), 'thread.json'), []);
  }
}
