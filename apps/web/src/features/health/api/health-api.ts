import { apiClient } from '../../../lib/api/client';
import type { HealthResponse } from '../types';

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiClient.get<HealthResponse>('/health', { signal });
}
