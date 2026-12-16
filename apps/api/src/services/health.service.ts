import type { HealthResponse } from '../types/api.js';

export function getHealthStatus(): HealthResponse {
  return {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  };
}
