import { join } from 'node:path';
import type { Config } from '~/server/shared/config/config';

export function createPaths(config: Config) {
  const results = join(config.root, 'results');
  const cache = join(config.root, '.cache');
  return {
    root: config.root,
    results,
    cache,
    dataset: join(config.root, 'dataset', 'prs.json'),
    telemetry: join(results, 'telemetry.json'),
    skills: join(config.root, 'skills'),
    jobs: join(cache, 'jobs'),
    repos: join(cache, 'repos'),
    change: (pr: string) => join(results, pr),
    judging: (pr: string) => join(results, pr, 'judging.json'),
    clustering: (pr: string) => join(results, pr, 'clustering.json'),
    judgeTranscript: (pr: string, judge: string, batchId: string) =>
      join(results, pr, 'judges', judge, `${batchId}.jsonl`),
    clusterTranscript: (pr: string, id: string) => join(results, pr, 'cluster', `${id}.jsonl`),
    run: (pr: string, contestant: string, trial: number) => join(results, pr, 'runs', contestant, String(trial)),
  };
}

export type Paths = ReturnType<typeof createPaths>;
