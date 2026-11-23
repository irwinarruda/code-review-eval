import type { BenchRepository } from '~/client/modules/bench/app/repositories/BenchRepository';
import { apiClient } from '~/client/shared/app/gateways/ApiClient';
import {
  type AddPullRequestRequestDTO,
  BenchStateResponseDTO,
  JobDTO,
  PullRequestDTO,
  RunDetailResponseDTO,
  type StartJobRequestDTO,
} from '~/contracts/http/bench/bench';

export const apiBenchRepository: BenchRepository = {
  async getState(): Promise<BenchStateResponseDTO> {
    const response = await apiClient.request('/api/local/state', { cache: 'no-store' });
    return BenchStateResponseDTO.parse(await response.json());
  },

  async startJob(dto: StartJobRequestDTO): Promise<JobDTO> {
    const response = await apiClient.request('/api/local/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
    });
    return JobDTO.parse(await response.json());
  },

  async addPullRequest(dto: AddPullRequestRequestDTO): Promise<PullRequestDTO> {
    const response = await apiClient.request('/api/local/pull-requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
    });
    return PullRequestDTO.parse(await response.json());
  },

  async getRun(pr: string, contestant: string, trial: number): Promise<RunDetailResponseDTO> {
    const path = [pr, contestant, String(trial)].map(encodeURIComponent).join('/');
    const response = await apiClient.request(`/api/local/runs/${path}`, { cache: 'no-store' });
    return RunDetailResponseDTO.parse(await response.json());
  },
};
