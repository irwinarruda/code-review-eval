import { parseApiError } from '~/client/shared/error/ApiError';

export class ApiClient {
  async request(url: string, options?: RequestInit): Promise<Response> {
    const response = await fetch(url, options);
    if (response.ok) return response;
    throw await parseApiError(response);
  }
}

export const apiClient = new ApiClient();
