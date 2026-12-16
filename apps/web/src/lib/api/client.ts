import { env } from '../../config/env';
import { createApiClient } from './api-client';

export const apiClient = createApiClient({ baseUrl: env.apiBaseUrl });
