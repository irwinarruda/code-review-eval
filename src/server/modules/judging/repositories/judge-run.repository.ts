import type { JudgeRun } from '~/domain/judging/judge-run';
import type { Paths } from '~/server/shared/config/paths';
import { readJson, writeJson } from '~/server/shared/utils/json-file';

export class JudgeRunRepository {
  constructor(private readonly paths: Paths) {}

  list(pr: string) {
    return readJson<JudgeRun[]>(this.paths.judging(pr), []);
  }

  append(pr: string, run: JudgeRun) {
    writeJson(this.paths.judging(pr), [...this.list(pr), run]);
  }

  clear(pr: string, judge?: string) {
    const remaining = judge ? this.list(pr).filter((run) => run.judge !== judge) : [];
    writeJson(this.paths.judging(pr), remaining);
  }

  transcriptPath(pr: string, judge: string, batchId: string) {
    return this.paths.judgeTranscript(pr, judge, batchId);
  }
}
