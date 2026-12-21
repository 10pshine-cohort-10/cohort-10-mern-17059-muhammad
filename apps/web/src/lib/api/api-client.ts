import { ApiError } from './api-error';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type FetchImplementation = (input: string, init: RequestInit) => Promise<Response>;

export type ApiQueryValue = string | number | boolean | null | undefined;

export interface ApiRequestOptions {
  auth?: boolean;
  body?: unknown;
  headers?: HeadersInit;
  query?: Record<string, ApiQueryValue>;
  signal?: AbortSignal;
}

export interface ApiAuthHandlers {
  getAccessToken: () => string | null;
  refreshAccessToken: () => Promise<string | null>;
}

export interface ApiClient {
  request<T>(method: HttpMethod, path: string, options?: ApiRequestOptions): Promise<T>;
  get<T>(path: string, options?: ApiRequestOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;
  put<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T>;
  delete<T = void>(path: string, options?: ApiRequestOptions): Promise<T>;
}

export interface CreateApiClientOptions {
  auth?: ApiAuthHandlers;
  baseUrl: string;
  fetchImpl?: FetchImplementation;
}

interface ServerErrorBody {
  code: string;
  message: string;
  details: readonly unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAbortError(error: unknown): boolean {
  return isRecord(error) && error.name === 'AbortError';
}

function readServerError(payload: unknown): ServerErrorBody | null {
  if (!isRecord(payload) || !isRecord(payload.error)) {
    return null;
  }

  const { code, message, details } = payload.error;

  if (typeof code !== 'string' || typeof message !== 'string') {
    return null;
  }

  return {
    code,
    message,
    details: Array.isArray(details) ? details : [],
  };
}

function buildUrl(
  baseUrl: string,
  path: string,
  query: Record<string, ApiQueryValue> | undefined,
): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${normalizedBase}${normalizedPath}`);

  if (query !== undefined) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function invalidResponseError(): ApiError {
  return new ApiError(
    0,
    'INVALID_RESPONSE',
    'The server returned an unexpected response. Please try again.',
  );
}

export function createApiClient(options: CreateApiClientOptions): ApiClient {
  const fetchImpl: FetchImplementation =
    options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));

  async function request<T>(
    method: HttpMethod,
    path: string,
    requestOptions: ApiRequestOptions = {},
  ): Promise<T> {
    const authEnabled = requestOptions.auth !== false;

    async function send(accessToken: string | null): Promise<Response> {
      const headers = new Headers(requestOptions.headers);
      headers.set('Accept', 'application/json');

      if (authEnabled && accessToken !== null) {
        headers.set('Authorization', `Bearer ${accessToken}`);
      }

      let body: string | undefined;

      if (requestOptions.body !== undefined) {
        headers.set('Content-Type', 'application/json');
        body = JSON.stringify(requestOptions.body);
      }

      try {
        return await fetchImpl(
          buildUrl(options.baseUrl, path, requestOptions.query),
          {
            method,
            headers,
            body,
            credentials: 'include',
            signal: requestOptions.signal,
          },
        );
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }

        throw new ApiError(
          0,
          'NETWORK_ERROR',
          'Unable to reach the server. Check your connection and try again.',
        );
      }
    }

    const accessToken = authEnabled ? (options.auth?.getAccessToken() ?? null) : null;
    let response = await send(accessToken);

    if (authEnabled && response.status === 401 && options.auth !== undefined) {
      const refreshedToken = await options.auth.refreshAccessToken();

      if (refreshedToken !== null) {
        response = await send(refreshedToken);
      }
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.toLowerCase().includes('application/json');
    let payload: unknown = null;

    if (isJson) {
      try {
        payload = await response.json();
      } catch {
        if (response.ok) {
          throw invalidResponseError();
        }
      }
    }

    if (!response.ok) {
      const serverError = readServerError(payload);

      throw new ApiError(
        response.status,
        serverError?.code ?? 'REQUEST_FAILED',
        serverError?.message ?? `The request failed with status ${response.status}.`,
        serverError?.details ?? [],
      );
    }

    if (!isJson || payload === null) {
      throw invalidResponseError();
    }

    return payload as T;
  }

  return {
    request,
    get<T>(path: string, requestOptions?: ApiRequestOptions): Promise<T> {
      return request<T>('GET', path, requestOptions);
    },
    post<T>(path: string, body?: unknown, requestOptions: ApiRequestOptions = {}): Promise<T> {
      return request<T>('POST', path, { ...requestOptions, body });
    },
    put<T>(path: string, body?: unknown, requestOptions: ApiRequestOptions = {}): Promise<T> {
      return request<T>('PUT', path, { ...requestOptions, body });
    },
    patch<T>(path: string, body?: unknown, requestOptions: ApiRequestOptions = {}): Promise<T> {
      return request<T>('PATCH', path, { ...requestOptions, body });
    },
    delete<T = void>(path: string, requestOptions?: ApiRequestOptions): Promise<T> {
      return request<T>('DELETE', path, requestOptions);
    },
  };
}
