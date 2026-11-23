import type {
  AddPullRequestRequestDTO,
  BenchStateResponseDTO,
  JobDTO,
  PullRequestDTO,
  RunDetailResponseDTO,
  StartJobRequestDTO,
} from '~/contracts/http/bench/bench';

export interface BenchRepository {
  getState(): Promise<BenchStateResponseDTO>;
  startJob(dto: StartJobRequestDTO): Promise<JobDTO>;
  stopJob(): Promise<JobDTO | undefined>;
  addPullRequest(dto: AddPullRequestRequestDTO): Promise<PullRequestDTO>;
  getRun(pr: string, contestant: string, trial: number): Promise<RunDetailResponseDTO>;
  deleteRun(pr: string, contestant: string, trial: number): Promise<void>;
}
