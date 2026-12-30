import { ApiError } from '../api/api-error';

export interface AccessTokenStore {
  clear: () => void;
  getAccessToken: () => string | null;
  refresh: () => Promise<string | null>;
  setAccessToken: (token: string) => void;
  subscribe: (listener: () => void) => () => void;
}

export interface AccessTokenStoreOptions {
  refreshAccessToken: () => Promise<string>;
}

/**
 * Keeps the short-lived access token in memory only. Refresh requests are
 * single-flight so concurrent 401 responses cannot race to rotate the refresh
 * cookie.
 */
export function createAccessTokenStore(
  options: AccessTokenStoreOptions,
): AccessTokenStore {
  let accessToken: string | null = null;
  let refreshPromise: Promise<string | null> | null = null;
  const listeners = new Set<() => void>();

  function setToken(token: string | null): void {
    if (accessToken === token) {
      return;
    }

    accessToken = token;

    for (const listener of [...listeners]) {
      listener();
    }
  }

  async function performRefresh(): Promise<string | null> {
    try {
      const token = await options.refreshAccessToken();
      setToken(token);
      return token;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setToken(null);
        return null;
      }

      throw error;
    }
  }

  return {
    getAccessToken() {
      return accessToken;
    },

    setAccessToken(token) {
      setToken(token);
    },

    clear() {
      setToken(null);
    },

    refresh() {
      if (refreshPromise === null) {
        refreshPromise = performRefresh().finally(() => {
          refreshPromise = null;
        });
      }

      return refreshPromise;
    },

    subscribe(listener) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
  };
}
