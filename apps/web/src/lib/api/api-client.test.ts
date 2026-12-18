import {
  createApiClient,
  type FetchImplementation,
} from './api-client';
import { ApiError } from './api-error';

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json' }),
    json: async () => body,
  } as Response;
}

function createFetchMock(): jest.MockedFunction<FetchImplementation> {
  return jest.fn() as jest.MockedFunction<FetchImplementation>;
}

describe('API client', () => {
  it('builds the URL, includes credentials, and returns parsed JSON', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 'ok',
        timestamp: '2026-01-01T00:00:00.000Z',
        uptimeSeconds: 12,
      }),
    );
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api/',
      fetchImpl: fetchMock,
    });

    const health = await client.get<{ status: string }>('/health', {
      query: { verbose: true },
    });

    expect(health).toEqual({
      status: 'ok',
      timestamp: '2026-01-01T00:00:00.000Z',
      uptimeSeconds: 12,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;

    expect(url).toBe('http://localhost:4000/api/health?verbose=true');
    expect(init.method).toBe('GET');
    expect(init.credentials).toBe('include');
    expect(headers.get('Accept')).toBe('application/json');
  });

  it('sends JSON request bodies', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(jsonResponse({ saved: true }, 201));
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
    });

    await client.post('/notes', { title: 'A note' });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;

    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ title: 'A note' }));
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('sends PUT requests with JSON bodies', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(jsonResponse({ updated: true }));
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
    });

    await client.put('/notes/note-1/tags', { tagIds: ['tag-1'] });

    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;

    expect(init.method).toBe('PUT');
    expect(init.body).toBe(JSON.stringify({ tagIds: ['tag-1'] }));
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('maps server error responses to ApiError', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check the submitted information.',
            details: [{ field: 'email', message: 'Enter a valid email address.' }],
          },
        },
        400,
      ),
    );
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
    });

    await expect(client.get('/notes')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Please check the submitted information.',
      details: [{ field: 'email', message: 'Enter a valid email address.' }],
    });
  });

  it('maps network failures to a safe ApiError', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
    });

    const error: unknown = await client.get('/health').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the server. Check your connection and try again.',
    });
  });

  it('attaches the in-memory access token to authenticated requests', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(jsonResponse({ user: { id: 'user-1' } }));
    const getAccessToken = jest.fn(() => 'access-token');
    const refreshAccessToken = jest.fn(async () => 'fresh-token');
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
      auth: { getAccessToken, refreshAccessToken },
    });

    await client.get('/v1/auth/me');

    const [, init] = fetchMock.mock.calls[0];
    const headers = init.headers as Headers;

    expect(headers.get('Authorization')).toBe('Bearer access-token');
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });

  it('refreshes once and retries a request that returns 401', async () => {
    const fetchMock = createFetchMock();
    fetchMock
      .mockResolvedValueOnce(
        jsonResponse(
          { error: { code: 'UNAUTHORIZED', message: 'Unauthorized.', details: [] } },
          401,
        ),
      )
      .mockResolvedValueOnce(jsonResponse({ user: { id: 'user-1' } }));
    const getAccessToken = jest.fn(() => 'expired-token');
    const refreshAccessToken = jest.fn(async () => 'fresh-token');
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
      auth: { getAccessToken, refreshAccessToken },
    });

    await expect(client.get('/v1/auth/me')).resolves.toEqual({ user: { id: 'user-1' } });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    const firstHeaders = fetchMock.mock.calls[0][1].headers as Headers;
    const retryHeaders = fetchMock.mock.calls[1][1].headers as Headers;
    expect(firstHeaders.get('Authorization')).toBe('Bearer expired-token');
    expect(retryHeaders.get('Authorization')).toBe('Bearer fresh-token');
  });

  it('does not retry when refresh returns null', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'Unauthorized.', details: [] } },
        401,
      ),
    );
    const refreshAccessToken = jest.fn(async () => null);
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
      auth: { getAccessToken: () => 'expired-token', refreshAccessToken },
    });

    await expect(client.get('/v1/auth/me')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHORIZED',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('skips auth headers and refresh handling when auth is disabled', async () => {
    const fetchMock = createFetchMock();
    fetchMock.mockResolvedValue(
      jsonResponse(
        { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.', details: [] } },
        401,
      ),
    );
    const getAccessToken = jest.fn(() => 'access-token');
    const refreshAccessToken = jest.fn(async () => 'fresh-token');
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      fetchImpl: fetchMock,
      auth: { getAccessToken, refreshAccessToken },
    });

    await expect(
      client.post(
        '/v1/auth/login',
        { email: 'ada@example.com', password: 'password' },
        { auth: false },
      ),
    ).rejects.toMatchObject({ status: 401, code: 'INVALID_CREDENTIALS' });

    const headers = fetchMock.mock.calls[0][1].headers as Headers;
    expect(headers.get('Authorization')).toBeNull();
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});
