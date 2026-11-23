import { mock } from 'bun:test';
import type { BenchRepository } from '~/client/modules/bench/app/repositories/BenchRepository';
import type {
  BenchRunDTO,
  BenchStateResponseDTO,
  ContestantDTO,
  JobDTO,
  PullRequestDTO,
} from '~/contracts/http/bench/bench';

export function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((onResolve, onReject) => {
    resolve = onResolve;
    reject = onReject;
  });
  return { promise, resolve, reject };
}

export function pullRequest(id: string): PullRequestDTO {
  return {
    id,
    repo: 'owner/repo',
    number: 1,
    title: id,
    url: `https://example.test/${id}`,
    additions: 1,
    deletions: 1,
    head: 'abc',
  };
}

export function contestant(slug: string, harness = 'claude'): ContestantDTO {
  return { slug, harness, model: slug, effort: 'high' };
}

export function run(pr: string, contestantSlug: string, trial: number): BenchRunDTO {
  return {
    pr,
    contestant: contestantSlug,
    trial,
    issues: 2,
    confirmed: 1,
    isScored: true,
    flags: [],
    startedAt: '2026-11-22T10:00:00.000Z',
    durationMs: 1000,
  };
}

export function job(id: string, isRunning: boolean, startedAt = '2026-11-22T10:00:00.000Z'): JobDTO {
  return { id, startedAt, isRunning, pullRequests: ['first'], contestants: ['opus'], trials: 1, tasks: [] };
}

export function benchState(patch: Partial<BenchStateResponseDTO> = {}): BenchStateResponseDTO {
  return {
    pullRequests: [pullRequest('first'), pullRequest('second')],
    models: [
      { harness: 'claude', model: 'opus', efforts: ['high'], defaultEffort: 'high' },
      { harness: 'claude', model: 'haiku', efforts: ['high'], defaultEffort: 'high' },
      { harness: 'codex', model: 'luna', efforts: ['high'], defaultEffort: 'high' },
    ],
    contestants: [contestant('opus'), contestant('haiku'), contestant('luna', 'codex')],
    council: ['judge-a', 'judge-b', 'judge-c'],
    agents: [],
    inspector: 'inspector',
    trials: 2,
    runs: [],
    jobs: [],
    ...patch,
  };
}

export function createFakeBenchRepository(state: BenchStateResponseDTO = benchState()) {
  return {
    getState: mock<BenchRepository['getState']>(async () => state),
    startJob: mock<BenchRepository['startJob']>(async () => job('started', true)),
    stopJob: mock<BenchRepository['stopJob']>(async () => job('stopped', false)),
    addPullRequest: mock<BenchRepository['addPullRequest']>(async () => pullRequest('added')),
    getRun: mock<BenchRepository['getRun']>(async (pr, contestantSlug, trial) => ({
      run: run(pr, contestantSlug, trial),
      thread: [],
    })),
    deleteRun: mock<BenchRepository['deleteRun']>(async () => undefined),
  };
}
