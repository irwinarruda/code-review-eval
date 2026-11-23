import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test';
import { create } from 'zustand';
import { computed } from 'zustand-computed-state';
import {
  BenchErrorCode,
  BenchPollIntervalMs,
  type BenchService,
  createBenchService,
} from '~/client/modules/bench/app/services/BenchService';
import { container } from '~/client/shared/container';
import type { BenchStateResponseDTO, JobDTO } from '~/contracts/http/bench/bench';
import { JobMode } from '~/domain/bench/job';
import { benchState, createDeferred, createFakeBenchRepository, job, pullRequest, run } from './FakeBenchRepository';

function createStore(repository = createFakeBenchRepository()) {
  container.register('BenchRepository', repository);
  return { repository, store: create<BenchService>()(computed(createBenchService)) };
}

async function flush() {
  for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
}

describe('bench selection', () => {
  test('nothing is selected after loading, and the trials come from the server', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    expect(store.getState().selectedPullRequestIds).toEqual([]);
    expect(store.getState().selectedContestantSlugs).toEqual([]);
    expect(store.getState().jobTrials).toBe(2);
    expect(store.getState().canStartJob).toBe(false);
  });

  test('toggles one pull request and every pull request', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().togglePullRequest('second');
    expect(store.getState().selectedPullRequestIds).toEqual(['second']);
    store.getState().toggleAllPullRequests();
    expect(store.getState().selectedPullRequestIds).toEqual(['first', 'second']);
    store.getState().toggleAllPullRequests();
    expect(store.getState().selectedPullRequestIds).toEqual([]);
  });

  test('selects and clears a whole provider without touching the others', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().toggleContestant('luna');
    store.getState().selectContestants(['opus', 'haiku']);
    expect(store.getState().selectedContestantSlugs).toEqual(['luna', 'opus', 'haiku']);
    store.getState().selectContestants(['opus']);
    expect(store.getState().selectedContestantSlugs).toEqual(['luna', 'opus', 'haiku']);
    store.getState().deselectContestants(['opus', 'haiku']);
    expect(store.getState().selectedContestantSlugs).toEqual(['luna']);
  });

  test('toggling a model selects its default effort, and again clears every effort of it', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().toggleModel('claude', 'opus');
    expect(store.getState().selectedContestantSlugs).toEqual(['opus']);
    store.getState().toggleModel('codex', 'luna');
    store.getState().toggleModel('claude', 'opus');
    expect(store.getState().selectedContestantSlugs).toEqual(['luna']);
    store.getState().toggleModel('claude', 'nobody');
    expect(store.getState().selectedContestantSlugs).toEqual(['luna']);
  });

  test('keeps the trials the owner chose inside 1 to 10', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().chooseTrials(40);
    expect(store.getState().jobTrials).toBe(10);
    store.getState().chooseTrials(0);
    expect(store.getState().jobTrials).toBe(1);
    store.getState().chooseTrials(Number.NaN);
    expect(store.getState().jobTrials).toBe(1);
  });

  test('drops a selection the server no longer lists', async () => {
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().toggleAllPullRequests();
    repository.getState.mockResolvedValueOnce(benchState({ pullRequests: [pullRequest('second')] }));
    await store.getState().bootstrapBench();
    expect(store.getState().selectedPullRequestIds).toEqual(['second']);
  });
});

describe('review runs a job will start', () => {
  test('counts pull requests times contestants times trials', async () => {
    const { store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().toggleAllPullRequests();
    store.getState().selectContestants(['opus', 'haiku', 'luna']);
    expect(store.getState().runsRequested).toBe(12);
    expect(store.getState().runsToStart).toBe(12);
    expect(store.getState().runsToSkip).toBe(0);
    expect(store.getState().canStartJob).toBe(true);
  });

  test('leaves out the runs that already exist, only inside the selection and the chosen trials', async () => {
    const runs = [run('first', 'opus', 1), run('first', 'opus', 2), run('first', 'opus', 3), run('second', 'luna', 1)];
    const { store } = createStore(createFakeBenchRepository(benchState({ runs })));
    await store.getState().bootstrapBench();
    store.getState().togglePullRequest('first');
    store.getState().selectContestants(['opus', 'haiku']);
    expect(store.getState().runsRequested).toBe(4);
    expect(store.getState().runsToSkip).toBe(2);
    expect(store.getState().runsToStart).toBe(2);
    store.getState().chooseTrials(3);
    expect(store.getState().runsToStart).toBe(3);
  });

  test('posts the selection and shows the new job first', async () => {
    const { repository, store } = createStore(
      createFakeBenchRepository(benchState({ jobs: [job('older', false, '2026-11-21T10:00:00.000Z')] }))
    );
    await store.getState().bootstrapBench();
    store.getState().togglePullRequest('first');
    store.getState().toggleContestant('opus');
    const started = await store.getState().startJob();
    expect(repository.startJob).toHaveBeenCalledWith({ pullRequests: ['first'], contestants: ['opus'], trials: 2 });
    expect(started?.id).toBe('started');
    expect(store.getState().benchJobs.map((item) => item.id)).toEqual(['started', 'older']);
    expect(store.getState().isJobStarting).toBe(false);
    store.getState().stopBenchPolling();
  });

  test('does not post an empty selection, and keeps a server refusal as the job error', async () => {
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    expect(await store.getState().startJob()).toBeUndefined();
    expect(repository.startJob).not.toHaveBeenCalled();
    store.getState().togglePullRequest('first');
    store.getState().toggleContestant('opus');
    repository.startJob.mockRejectedValueOnce(new Error('boom'));
    expect(await store.getState().startJob()).toBeUndefined();
    expect(store.getState().jobError).toBe(BenchErrorCode.Starting);
    expect(store.getState().isJobStarting).toBe(false);
  });
});

describe('bench polling', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('does not poll when no job is running', async () => {
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ jobs: [job('done', false)] })));
    await store.getState().bootstrapBench();
    expect(store.getState().isBenchPolling).toBe(false);
    jest.advanceTimersByTime(BenchPollIntervalMs * 3);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(1);
  });

  test('polls every two seconds while a job runs and stops when it finishes', async () => {
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ jobs: [job('live', true)] })));
    await store.getState().bootstrapBench();
    expect(store.getState().isBenchPolling).toBe(true);
    jest.advanceTimersByTime(BenchPollIntervalMs - 1);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(2);
    repository.getState.mockResolvedValueOnce(benchState({ jobs: [job('live', false)] }));
    jest.advanceTimersByTime(BenchPollIntervalMs);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(3);
    expect(store.getState().isBenchPolling).toBe(false);
    expect(store.getState().hasRunningJob).toBe(false);
    jest.advanceTimersByTime(BenchPollIntervalMs * 3);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(3);
  });

  test('stops polling when the screen goes away', async () => {
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ jobs: [job('live', true)] })));
    await store.getState().bootstrapBench();
    store.getState().stopBenchPolling();
    expect(store.getState().isBenchPolling).toBe(false);
    jest.advanceTimersByTime(BenchPollIntervalMs * 3);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(1);
  });

  test('keeps polling through a failed refresh while the last known job is running', async () => {
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ jobs: [job('live', true)] })));
    await store.getState().bootstrapBench();
    repository.getState.mockRejectedValueOnce(new Error('server restarting'));
    jest.advanceTimersByTime(BenchPollIntervalMs);
    await flush();
    expect(store.getState().benchError).toBe(BenchErrorCode.Loading);
    expect(store.getState().isBenchPolling).toBe(true);
    jest.advanceTimersByTime(BenchPollIntervalMs);
    await flush();
    expect(store.getState().benchError).toBeUndefined();
    store.getState().stopBenchPolling();
  });

  test('starting a job turns polling on', async () => {
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().togglePullRequest('first');
    store.getState().toggleContestant('opus');
    await store.getState().startJob();
    expect(store.getState().isBenchPolling).toBe(true);
    jest.advanceTimersByTime(BenchPollIntervalMs);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(2);
    store.getState().stopBenchPolling();
  });
});

describe('stale bench responses', () => {
  test('a refresh that started before a job was posted cannot remove that job', async () => {
    const stale = createDeferred<BenchStateResponseDTO>();
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().togglePullRequest('first');
    store.getState().toggleContestant('opus');
    repository.getState.mockReturnValueOnce(stale.promise);
    const refreshing = store.getState().bootstrapBench();
    await store.getState().startJob();
    stale.resolve(benchState({ jobs: [] }));
    await refreshing;
    expect(store.getState().benchJobs.map((item: JobDTO) => item.id)).toEqual(['started']);
    store.getState().stopBenchPolling();
  });

  test('a refresh that started before a pull request was added cannot remove it', async () => {
    const stale = createDeferred<BenchStateResponseDTO>();
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    repository.getState.mockReturnValueOnce(stale.promise);
    const refreshing = store.getState().bootstrapBench();
    await store.getState().addPullRequest({ repo: 'owner/repo', number: 9 });
    stale.resolve(benchState());
    await refreshing;
    expect(store.getState().benchPullRequests.map((item) => item.id)).toEqual(['first', 'second', 'added']);
    expect(store.getState().selectedPullRequestIds).toEqual(['added']);
  });

  test('an older refresh that answers last is ignored', async () => {
    const older = createDeferred<BenchStateResponseDTO>();
    const { repository, store } = createStore();
    repository.getState.mockReturnValueOnce(older.promise);
    const first = store.getState().bootstrapBench();
    repository.getState.mockResolvedValueOnce(benchState({ pullRequests: [pullRequest('newest')] }));
    await store.getState().bootstrapBench();
    older.resolve(benchState({ pullRequests: [pullRequest('oldest')] }));
    await first;
    expect(store.getState().benchPullRequests.map((item) => item.id)).toEqual(['newest']);
    expect(store.getState().isBenchBootstrapping).toBe(false);
  });

  test('a response that arrives after the screen left is ignored', async () => {
    const pending = createDeferred<BenchStateResponseDTO>();
    const { repository, store } = createStore();
    repository.getState.mockReturnValueOnce(pending.promise);
    const loading = store.getState().bootstrapBench();
    store.getState().stopBenchPolling();
    pending.resolve(benchState({ jobs: [job('live', true)] }));
    await loading;
    expect(store.getState().isBenchLoaded).toBe(false);
    expect(store.getState().isBenchPolling).toBe(false);
    expect(store.getState().isBenchBootstrapping).toBe(false);
  });

  test('a failed add keeps the list and stores the error', async () => {
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    repository.addPullRequest.mockRejectedValueOnce(new Error('not found'));
    expect(await store.getState().addPullRequest({ repo: 'owner/repo', number: 404 })).toBeUndefined();
    expect(store.getState().pullRequestError).toBe(BenchErrorCode.Adding);
    expect(store.getState().benchPullRequests).toHaveLength(2);
    expect(store.getState().isPullRequestAdding).toBe(false);
  });
});

describe('bench data for the run page', () => {
  test('loads the contestants once and never starts polling', async () => {
    jest.useFakeTimers();
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ jobs: [job('live', true)] })));
    await store.getState().loadBenchOnce();
    await store.getState().loadBenchOnce();
    expect(store.getState().benchContestants).toHaveLength(3);
    expect(store.getState().isBenchPolling).toBe(false);
    jest.advanceTimersByTime(BenchPollIntervalMs * 2);
    await flush();
    expect(repository.getState).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

describe('pipeline modes, recovery, stopping, and deleting runs', () => {
  test('adversarial-only mode starts with pull requests alone and sends mode judge', async () => {
    const { repository, store } = createStore();
    await store.getState().bootstrapBench();
    store.getState().chooseJobMode(JobMode.Judge);
    expect(store.getState().canStartJob).toBe(false);
    store.getState().togglePullRequest('first');
    expect(store.getState().canStartJob).toBe(true);
    await store.getState().startJob();
    expect(repository.startJob).toHaveBeenCalledWith({
      pullRequests: ['first'],
      contestants: [],
      trials: 1,
      mode: JobMode.Judge,
    });
    store.getState().stopBenchPolling();
  });

  test('retryFailed counts failed runs as work to start and forwards retryFailed in review mode', async () => {
    const failedRun = { ...run('first', 'opus', 1), exitCode: 1, failureReason: 'Rate limit reached', isScored: false };
    const { repository, store } = createStore(createFakeBenchRepository(benchState({ runs: [failedRun] })));
    await store.getState().bootstrapBench();
    store.getState().chooseJobMode(JobMode.Review);
    store.getState().chooseTrials(1);
    store.getState().togglePullRequest('first');
    store.getState().toggleContestant('opus');
    expect(store.getState().runsFailed).toBe(1);
    expect(store.getState().runsToStart).toBe(0);
    store.getState().toggleRetryFailed();
    expect(store.getState().runsToStart).toBe(1);
    await store.getState().startJob();
    expect(repository.startJob).toHaveBeenCalledWith({
      pullRequests: ['first'],
      contestants: ['opus'],
      trials: 1,
      mode: JobMode.Review,
      retryFailed: true,
    });
    store.getState().stopBenchPolling();
  });

  test('stops a running job and deletes a run while refreshing bench state', async () => {
    const { repository, store } = createStore(
      createFakeBenchRepository(benchState({ jobs: [job('live', true)], runs: [run('first', 'opus', 1)] }))
    );
    await store.getState().bootstrapBench();
    repository.stopJob.mockResolvedValueOnce({ ...job('live', false), error: 'Stopped by user' });
    const stopped = await store.getState().stopJob();
    expect(stopped?.error).toBe('Stopped by user');
    expect(store.getState().hasRunningJob).toBe(false);
    expect(store.getState().isBenchPolling).toBe(false);

    repository.getState.mockResolvedValueOnce(benchState({ jobs: [], runs: [] }));
    const deleted = await store.getState().deleteRun('first', 'opus', 1);
    expect(deleted).toBe(true);
    expect(repository.deleteRun).toHaveBeenCalledWith('first', 'opus', 1);
    expect(store.getState().benchRuns).toHaveLength(0);
  });
});
