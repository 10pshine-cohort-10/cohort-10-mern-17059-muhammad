import { env } from '../../config/env';
import { createAccessTokenStore } from '../auth/access-token-store';
import { createApiClient } from './api-client';

interface RefreshResponse {
  accessToken: string;
}

// The refresh client has no auth handlers of its own, so a rejected refresh
// request cannot recursively attempt another refresh.
const refreshClient = createApiClient({ baseUrl: env.apiBaseUrl });

export const accessTokenStore = createAccessTokenStore({
  async refreshAccessToken() {
    const response = await refreshClient.post<RefreshResponse>('/v1/auth/refresh');
    return response.accessToken;
  },
});

export const apiClient = createApiClient({
  baseUrl: env.apiBaseUrl,
  auth: {
    getAccessToken: () => accessTokenStore.getAccessToken(),
    refreshAccessToken: () => accessTokenStore.refresh(),
  },
});
