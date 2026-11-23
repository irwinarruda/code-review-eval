import type { StateCreator } from 'zustand';
import { container } from '~/client/shared/container';
import { type ApiError, clientError } from '~/client/shared/error/ApiError';
import type { RunDetailResponseDTO } from '~/contracts/http/bench/bench';
import type { ValueOf } from '~/domain/shared/value-of';

export const RunErrorCode = {
  Loading: 'loading',
} as const;
export type RunErrorCode = ValueOf<typeof RunErrorCode>;

export interface RunService {
  runDetail?: RunDetailResponseDTO;
  isRunLoading: boolean;
  runError?: RunErrorCode | ApiError;
  loadRun: (pr: string, contestant: string, trial: number) => Promise<void>;
  closeRun: () => void;
}

export const createRunService: StateCreator<RunService> = (set) => {
  let runRequest = 0;
  return {
    runDetail: undefined,
    isRunLoading: false,
    runError: undefined,
    async loadRun(pr, contestant, trial) {
      const request = ++runRequest;
      set({ runDetail: undefined, isRunLoading: true, runError: undefined });
      try {
        const runDetail = await container.get('BenchRepository').getRun(pr, contestant, trial);
        if (request === runRequest) set({ runDetail });
      } catch (error) {
        if (request === runRequest) set({ runError: clientError(error, RunErrorCode.Loading) });
      } finally {
        if (request === runRequest) set({ isRunLoading: false });
      }
    },
    closeRun() {
      runRequest += 1;
      set({ runDetail: undefined, isRunLoading: false, runError: undefined });
    },
  };
};
