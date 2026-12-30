import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../../lib/api';
import { getHealth } from '../api/health-api';
import type { HealthResponse } from '../types';

export type BackendHealthState =
  | { status: 'checking' }
  | { status: 'online'; health: HealthResponse }
  | { status: 'offline'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof ApiError
    ? error.message
    : 'Unable to check the backend connection. Please try again.';
}

export function useBackendHealth(): BackendHealthState & { refresh: () => void } {
  const [state, setState] = useState<BackendHealthState>({ status: 'checking' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    setState({ status: 'checking' });

    async function check(): Promise<void> {
      try {
        const health = await getHealth(controller.signal);

        if (!controller.signal.aborted) {
          setState({ status: 'online', health });
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        setState({ status: 'offline', message: errorMessage(error) });
      }
    }

    void check();

    return () => {
      controller.abort();
    };
  }, [attempt]);

  const refresh = useCallback(() => {
    setAttempt((current) => current + 1);
  }, []);

  return { ...state, refresh };
}
