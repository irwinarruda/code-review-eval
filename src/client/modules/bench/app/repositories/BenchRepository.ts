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
  addPullRequest(dto: AddPullRequestRequestDTO): Promise<PullRequestDTO>;
  getRun(pr: string, contestant: string, trial: number): Promise<RunDetailResponseDTO>;
}
