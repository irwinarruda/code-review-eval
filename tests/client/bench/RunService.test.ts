import { expect, test } from 'bun:test';
import { create } from 'zustand';
import { computed } from 'zustand-computed-state';
import { createRunService, RunErrorCode, type RunService } from '~/client/modules/bench/app/services/RunService';
import { container } from '~/client/shared/container';
import type { RunDetailResponseDTO } from '~/contracts/http/bench/bench';
import { createDeferred, createFakeBenchRepository, run } from './FakeBenchRepository';

test('opening another run ignores the answer for the previous one', async () => {
  const slow = createDeferred<RunDetailResponseDTO>();
  const repository = createFakeBenchRepository();
  repository.getRun.mockReturnValueOnce(slow.promise);
  container.register('BenchRepository', repository);
  const store = create<RunService>()(computed(createRunService));
  const first = store.getState().loadRun('first', 'opus', 1);
  await store.getState().loadRun('second', 'opus', 2);
  slow.resolve({ run: run('first', 'opus', 1), thread: [] });
  await first;
  expect(store.getState().runDetail?.run.pr).toBe('second');
  expect(store.getState().isRunLoading).toBe(false);
});

test('a run that cannot be loaded leaves an error and no detail', async () => {
  const repository = createFakeBenchRepository();
  repository.getRun.mockRejectedValueOnce(new Error('gone'));
  container.register('BenchRepository', repository);
  const store = create<RunService>()(computed(createRunService));
  await store.getState().loadRun('first', 'opus', 1);
  expect(store.getState().runError).toBe(RunErrorCode.Loading);
  expect(store.getState().runDetail).toBeUndefined();
});
