import type { StateCreator } from 'zustand';
import { compute } from 'zustand-computed-state';
import { sortJobsNewestFirst } from '~/client/modules/bench/parsers/JobProgress';
import { buildModelRows, toggleModelRow } from '~/client/modules/bench/parsers/ModelRows';
import { planRuns, runKey } from '~/client/modules/bench/parsers/RunPlan';
import { container } from '~/client/shared/container';
import { type ApiError, clientError } from '~/client/shared/error/ApiError';
import type {
  AddPullRequestRequestDTO,
  BenchRunDTO,
  BenchStateResponseDTO,
  ContestantDTO,
  JobDTO,
  ModelDTO,
  PullRequestDTO,
  PullRequestPipelineDTO,
  StartJobRequestDTO,
} from '~/contracts/http/bench/bench';
import { JobMode } from '~/domain/bench/job';
import type { ValueOf } from '~/domain/shared/value-of';

export const BenchErrorCode = {
  Loading: 'loading',
  Starting: 'starting',
  Stopping: 'stopping',
  Deleting: 'deleting',
  Adding: 'adding',
} as const;
export type BenchErrorCode = ValueOf<typeof BenchErrorCode>;

export const BenchPollIntervalMs = 2000;
export const MinTrials = 1;
export const MaxTrials = 10;

export interface BenchService {
  benchPullRequests: PullRequestDTO[];
  benchPullRequestStates: PullRequestPipelineDTO[];
  benchModels: ModelDTO[];
  benchContestants: ContestantDTO[];
  benchRuns: BenchRunDTO[];
  benchJobs: JobDTO[];
  benchCouncil: string[];
  benchAgents: ContestantDTO[];
  benchInspector?: string;
  defaultTrials: number;
  chosenTrials?: number;
  jobMode: JobMode;
  retryFailed: boolean;
  selectedPullRequestIds: string[];
  selectedContestantSlugs: string[];
  isBenchLoaded: boolean;
  isBenchBootstrapping: boolean;
  isBenchPolling: boolean;
  isJobStarting: boolean;
  isJobStopping: boolean;
  deletingRunKey?: string;
  isPullRequestAdding: boolean;
  benchError?: BenchErrorCode | ApiError;
  jobError?: BenchErrorCode | ApiError;
  pullRequestError?: BenchErrorCode | ApiError;
  jobTrials: number;
  runsRequested: number;
  runsToStart: number;
  runsToSkip: number;
  runsFailed: number;
  canStartJob: boolean;
  hasRunningJob: boolean;
  bootstrapBench: () => Promise<void>;
  loadBenchOnce: () => Promise<void>;
  stopBenchPolling: () => void;
  togglePullRequest: (id: string) => void;
  toggleAllPullRequests: () => void;
  toggleModel: (harness: string, model: string) => void;
  toggleContestant: (slug: string) => void;
  selectContestants: (slugs: string[]) => void;
  deselectContestants: (slugs: string[]) => void;
  chooseTrials: (trials: number) => void;
  chooseJobMode: (mode: JobMode) => void;
  toggleRetryFailed: () => void;
  startJob: () => Promise<JobDTO | undefined>;
  startCustomJob: (dto: StartJobRequestDTO) => Promise<JobDTO | undefined>;
  stopJob: () => Promise<JobDTO | undefined>;
  deleteRun: (pr: string, contestant: string, trial: number) => Promise<boolean>;
  addPullRequest: (dto: AddPullRequestRequestDTO) => Promise<PullRequestDTO | undefined>;
  clearJobError: () => void;
  clearPullRequestError: () => void;
}

export const createBenchService: StateCreator<BenchService> = (set, get) => {
  let stateRequest = 0;
  let isWatching = false;
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  function schedulePoll() {
    clearTimeout(pollTimer);
    pollTimer = undefined;
    const { benchJobs } = get();
    const shouldPoll = isWatching && benchJobs.some((job) => job.isRunning);
    set({ isBenchPolling: shouldPoll });
    if (shouldPoll) pollTimer = setTimeout(loadBenchState, BenchPollIntervalMs);
  }
  async function loadBenchState() {
    const request = ++stateRequest;
    try {
      const state = await container.get('BenchRepository').getState();
      if (request !== stateRequest) return;
      set((current) => ({ ...readBenchState(state, current), benchError: undefined }));
    } catch (error) {
      if (request !== stateRequest) return;
      set({ benchError: clientError(error, BenchErrorCode.Loading) });
    } finally {
      if (request === stateRequest) {
        set({ isBenchBootstrapping: false });
        schedulePoll();
      }
    }
  }
  async function dispatchJob(dto: StartJobRequestDTO) {
    set({ isJobStarting: true, jobError: undefined });
    try {
      const job = await container.get('BenchRepository').startJob(dto);
      stateRequest += 1;
      set((state) => ({
        benchJobs: sortJobsNewestFirst([job, ...state.benchJobs.filter((item) => item.id !== job.id)]),
      }));
      schedulePoll();
      return job;
    } catch (error) {
      set({ jobError: clientError(error, BenchErrorCode.Starting) });
      return undefined;
    } finally {
      set({ isJobStarting: false });
    }
  }
  return {
    benchPullRequests: [],
    benchPullRequestStates: [],
    benchModels: [],
    benchContestants: [],
    benchRuns: [],
    benchJobs: [],
    benchCouncil: [],
    benchAgents: [],
    benchInspector: undefined,
    defaultTrials: MinTrials,
    chosenTrials: undefined,
    jobMode: JobMode.Full,
    retryFailed: false,
    selectedPullRequestIds: [],
    selectedContestantSlugs: [],
    isBenchLoaded: false,
    isBenchBootstrapping: false,
    isBenchPolling: false,
    isJobStarting: false,
    isJobStopping: false,
    deletingRunKey: undefined,
    isPullRequestAdding: false,
    benchError: undefined,
    jobError: undefined,
    pullRequestError: undefined,
    ...compute('bench', get, (state) => {
      const jobTrials = state.chosenTrials ?? state.defaultTrials;
      const plan = planRuns(
        state.selectedPullRequestIds,
        state.selectedContestantSlugs,
        jobTrials,
        state.benchRuns,
        state.retryFailed
      );
      const isValidSelection =
        state.jobMode === JobMode.Judge ? state.selectedPullRequestIds.length > 0 : plan.requested > 0;
      return {
        jobTrials,
        runsRequested: plan.requested,
        runsToStart: plan.toStart,
        runsToSkip: plan.toSkip,
        runsFailed: plan.failed,
        canStartJob: state.isBenchLoaded && !state.isJobStarting && isValidSelection,
        hasRunningJob: state.benchJobs.some((job) => job.isRunning),
      };
    }),
    async bootstrapBench() {
      const { isBenchLoaded } = get();
      isWatching = true;
      set({ isBenchBootstrapping: !isBenchLoaded, benchError: undefined });
      await loadBenchState();
    },
    async loadBenchOnce() {
      const { isBenchLoaded } = get();
      if (!isBenchLoaded) await loadBenchState();
    },
    stopBenchPolling() {
      isWatching = false;
      stateRequest += 1;
      schedulePoll();
      set({ isBenchBootstrapping: false });
    },
    togglePullRequest(id) {
      const { selectedPullRequestIds } = get();
      set({ selectedPullRequestIds: toggle(selectedPullRequestIds, id) });
    },
    toggleAllPullRequests() {
      const { benchPullRequests, selectedPullRequestIds } = get();
      const isEverySelected = selectedPullRequestIds.length === benchPullRequests.length;
      set({ selectedPullRequestIds: isEverySelected ? [] : benchPullRequests.map((pullRequest) => pullRequest.id) });
    },
    toggleModel(harness, model) {
      const { benchModels, benchContestants, selectedContestantSlugs } = get();
      const row = buildModelRows(benchModels, benchContestants, selectedContestantSlugs).find(
        (candidate) => candidate.harness === harness && candidate.model === model
      );
      if (!row) return;
      set({ selectedContestantSlugs: toggleModelRow(row, selectedContestantSlugs) });
    },
    toggleContestant(slug) {
      const { selectedContestantSlugs } = get();
      set({ selectedContestantSlugs: toggle(selectedContestantSlugs, slug) });
    },
    selectContestants(slugs) {
      const { selectedContestantSlugs } = get();
      const added = slugs.filter((slug) => !selectedContestantSlugs.includes(slug));
      set({ selectedContestantSlugs: [...selectedContestantSlugs, ...added] });
    },
    deselectContestants(slugs) {
      const { selectedContestantSlugs } = get();
      set({ selectedContestantSlugs: selectedContestantSlugs.filter((slug) => !slugs.includes(slug)) });
    },
    chooseTrials(trials) {
      if (!Number.isFinite(trials)) return;
      set({ chosenTrials: Math.min(MaxTrials, Math.max(MinTrials, Math.round(trials))) });
    },
    chooseJobMode(mode) {
      set({ jobMode: mode });
    },
    toggleRetryFailed() {
      set((state) => ({ retryFailed: !state.retryFailed }));
    },
    async startJob() {
      const { canStartJob, selectedPullRequestIds, selectedContestantSlugs, jobTrials, jobMode, retryFailed } = get();
      if (!canStartJob) return undefined;
      if (jobMode === JobMode.Judge) {
        return dispatchJob({
          pullRequests: selectedPullRequestIds,
          contestants: [],
          trials: 1,
          mode: JobMode.Judge,
        });
      }
      const payload: StartJobRequestDTO = {
        pullRequests: selectedPullRequestIds,
        contestants: selectedContestantSlugs,
        trials: jobTrials,
      };
      if (jobMode !== JobMode.Full) {
        payload.mode = jobMode;
      }
      if (retryFailed) {
        payload.retryFailed = true;
      }
      return dispatchJob(payload);
    },
    async startCustomJob(dto) {
      const { isBenchLoaded, isJobStarting } = get();
      if (!isBenchLoaded || isJobStarting) return undefined;
      return dispatchJob(dto);
    },
    async stopJob() {
      const { isJobStopping } = get();
      if (isJobStopping) return undefined;
      set({ isJobStopping: true, jobError: undefined });
      try {
        const stopped = await container.get('BenchRepository').stopJob();
        stateRequest += 1;
        if (stopped) {
          set((state) => ({
            benchJobs: sortJobsNewestFirst([stopped, ...state.benchJobs.filter((item) => item.id !== stopped.id)]),
          }));
        }
        schedulePoll();
        return stopped;
      } catch (error) {
        set({ jobError: clientError(error, BenchErrorCode.Stopping) });
        return undefined;
      } finally {
        set({ isJobStopping: false });
      }
    },
    async deleteRun(pr, contestant, trial) {
      const { deletingRunKey } = get();
      if (deletingRunKey !== undefined) return false;
      const key = runKey(pr, contestant, trial);
      set({ deletingRunKey: key, jobError: undefined });
      try {
        await container.get('BenchRepository').deleteRun(pr, contestant, trial);
        await loadBenchState();
        return true;
      } catch (error) {
        set({ jobError: clientError(error, BenchErrorCode.Deleting) });
        return false;
      } finally {
        set({ deletingRunKey: undefined });
      }
    },
    async addPullRequest(dto) {
      const { isPullRequestAdding } = get();
      if (isPullRequestAdding) return undefined;
      set({ isPullRequestAdding: true, pullRequestError: undefined });
      try {
        const pullRequest = await container.get('BenchRepository').addPullRequest(dto);
        stateRequest += 1;
        set((state) => ({
          benchPullRequests: [...state.benchPullRequests.filter((item) => item.id !== pullRequest.id), pullRequest],
          selectedPullRequestIds: [
            ...state.selectedPullRequestIds.filter((id) => id !== pullRequest.id),
            pullRequest.id,
          ],
        }));
        schedulePoll();
        return pullRequest;
      } catch (error) {
        set({ pullRequestError: clientError(error, BenchErrorCode.Adding) });
        return undefined;
      } finally {
        set({ isPullRequestAdding: false });
      }
    },
    clearJobError() {
      set({ jobError: undefined });
    },
    clearPullRequestError() {
      set({ pullRequestError: undefined });
    },
  };
};

function toggle(items: string[], item: string) {
  if (items.includes(item)) return items.filter((candidate) => candidate !== item);
  return [...items, item];
}

function readBenchState(state: BenchStateResponseDTO, current: BenchService) {
  return {
    benchPullRequests: state.pullRequests,
    benchPullRequestStates: state.pullRequestStates ?? [],
    benchModels: state.models,
    benchContestants: state.contestants,
    benchRuns: state.runs,
    benchJobs: sortJobsNewestFirst(state.jobs),
    benchCouncil: state.council,
    benchAgents: state.agents,
    benchInspector: state.inspector,
    defaultTrials: state.trials,
    selectedPullRequestIds: current.selectedPullRequestIds.filter((id) =>
      state.pullRequests.some((pullRequest) => pullRequest.id === id)
    ),
    selectedContestantSlugs: current.selectedContestantSlugs.filter((slug) =>
      state.contestants.some((contestant) => contestant.slug === slug)
    ),
    isBenchLoaded: true,
  };
}
