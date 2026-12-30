import { ApiError } from '../api/api-error';
import { createAccessTokenStore } from './access-token-store';

describe('access token store', () => {
  it('shares one refresh request across concurrent callers', async () => {
    let resolveRefresh: ((token: string) => void) | undefined;
    const refreshRequest = jest.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveRefresh = resolve;
        }),
    );
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    const listener = jest.fn();
    store.subscribe(listener);

    const first = store.refresh();
    const second = store.refresh();

    expect(refreshRequest).toHaveBeenCalledTimes(1);

    resolveRefresh?.('token-1');

    await expect(Promise.all([first, second])).resolves.toEqual(['token-1', 'token-1']);
    expect(store.getAccessToken()).toBe('token-1');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('clears the token and notifies listeners when refresh is unauthorized', async () => {
    const refreshRequest = jest.fn(async () => {
      throw new ApiError(401, 'UNAUTHORIZED', 'Session expired.');
    });
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    store.setAccessToken('old-token');
    const listener = jest.fn();
    store.subscribe(listener);

    await expect(store.refresh()).resolves.toBeNull();

    expect(store.getAccessToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rethrows non-unauthorized refresh failures without clearing the token', async () => {
    const networkError = new ApiError(
      0,
      'NETWORK_ERROR',
      'Unable to reach the server.',
    );
    const refreshRequest = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce('token-2');
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    store.setAccessToken('token-1');
    const listener = jest.fn();
    store.subscribe(listener);

    await expect(store.refresh()).rejects.toBe(networkError);
    expect(store.getAccessToken()).toBe('token-1');
    expect(listener).not.toHaveBeenCalled();

    await expect(store.refresh()).resolves.toBe('token-2');
    expect(store.getAccessToken()).toBe('token-2');
  });
});
