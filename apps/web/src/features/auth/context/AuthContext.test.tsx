import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ApiError } from '../../../lib/api';
import { createAccessTokenStore, type AccessTokenStore } from '../../../lib/auth/access-token-store';
import {
  getCurrentUser,
  loginAccount,
  logoutAccount,
  registerAccount,
  updateCurrentUser,
} from '../api/auth-api';
import { AuthProvider, useAuth } from './AuthContext';

jest.mock('../api/auth-api', () => ({
  getCurrentUser: jest.fn(),
  loginAccount: jest.fn(),
  logoutAccount: jest.fn(),
  registerAccount: jest.fn(),
  updateCurrentUser: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const getCurrentUserMock = jest.mocked(getCurrentUser);
const loginAccountMock = jest.mocked(loginAccount);
const logoutAccountMock = jest.mocked(logoutAccount);
const registerAccountMock = jest.mocked(registerAccount);
const updateCurrentUserMock = jest.mocked(updateCurrentUser);
const toastErrorMock = jest.mocked(toast.error);

const publicUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function unauthorizedError(): ApiError {
  return new ApiError(401, 'UNAUTHORIZED', 'Session expired.');
}

function createUnauthenticatedStore(): AccessTokenStore {
  return createAccessTokenStore({
    refreshAccessToken: () => Promise.reject(unauthorizedError()),
  });
}

function Probe() {
  const {
    status,
    user,
    login,
    logout,
    register,
    refreshProfile,
    updateProfile,
  } = useAuth();

  return (
    <div>
      <p data-testid="status">{status}</p>
      <p data-testid="user">{user?.email ?? 'none'}</p>
      <p data-testid="user-name">{user?.name ?? 'none'}</p>
      <button
        type="button"
        onClick={() => {
          void login({ email: 'ada@example.com', password: 'correct-password' });
        }}
      >
        Sign in
      </button>
      <button
        type="button"
        onClick={() => {
          void register({
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            password: 'correct-password',
          });
        }}
      >
        Register
      </button>
      <button
        type="button"
        onClick={() => {
          void refreshProfile().catch(() => undefined);
        }}
      >
        Refresh profile
      </button>
      <button
        type="button"
        onClick={() => {
          void updateProfile({ name: 'Ada Byron Lovelace' }).catch(() => undefined);
        }}
      >
        Update profile
      </button>
      <button
        type="button"
        onClick={() => {
          void logout().catch(() => undefined);
        }}
      >
        Sign out
      </button>
    </div>
  );
}

function renderProvider(store: AccessTokenStore) {
  return render(
    <AuthProvider store={store}>
      <Probe />
    </AuthProvider>,
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
    loginAccountMock.mockReset();
    logoutAccountMock.mockReset();
    registerAccountMock.mockReset();
    updateCurrentUserMock.mockReset();
    toastErrorMock.mockReset();
  });

  it('restores an authenticated session from the refresh cookie', async () => {
    const refreshRequest = jest.fn(async () => 'restored-token');
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });

    renderProvider(store);

    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(screen.getByTestId('user')).toHaveTextContent('ada@example.com');
    expect(refreshRequest).toHaveBeenCalledTimes(1);
    expect(store.getAccessToken()).toBe('restored-token');
    expect(getCurrentUserMock).toHaveBeenCalledTimes(1);
  });

  it('treats a rejected refresh cookie as unauthenticated', async () => {
    const store = createUnauthenticatedStore();

    renderProvider(store);

    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();
    expect(getCurrentUserMock).not.toHaveBeenCalled();
    expect(store.getAccessToken()).toBeNull();
  });

  it('clears the session and notifies when an active session expires', async () => {
    const refreshRequest = jest
      .fn<Promise<string>, []>()
      .mockResolvedValueOnce('restored-token')
      .mockRejectedValueOnce(unauthorizedError());
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });

    renderProvider(store);
    expect(await screen.findByText('authenticated')).toBeInTheDocument();

    await act(async () => {
      await expect(store.refresh()).resolves.toBeNull();
    });

    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();
    expect(screen.getByTestId('user')).toHaveTextContent('none');
    expect(toastErrorMock).toHaveBeenCalledWith(
      'Your session has expired. Please sign in again.',
    );
  });

  it('signs in with credentials and loads the profile', async () => {
    const store = createUnauthenticatedStore();
    loginAccountMock.mockResolvedValue({
      user: { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      accessToken: 'login-token',
    });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    const user = userEvent.setup();

    renderProvider(store);
    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(store.getAccessToken()).toBe('login-token');
    expect(loginAccountMock).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct-password',
    });
  });

  it('registers an account and reports whether automatic sign-in succeeded', async () => {
    const store = createUnauthenticatedStore();
    registerAccountMock.mockResolvedValue({ user: publicUser });
    loginAccountMock
      .mockResolvedValueOnce({
        user: { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' },
        accessToken: 'register-token',
      })
      .mockRejectedValueOnce(new ApiError(429, 'RATE_LIMITED', 'Too many attempts.'));
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    const user = userEvent.setup();

    renderProvider(store);
    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Register' }));

    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(store.getAccessToken()).toBe('register-token');
  });

  it('refreshes the profile from the current-user endpoint', async () => {
    const store = createAccessTokenStore({ refreshAccessToken: async () => 'token' });
    const updatedUser = { ...publicUser, name: 'Ada Byron Lovelace' };
    getCurrentUserMock
      .mockResolvedValueOnce({ user: publicUser })
      .mockResolvedValueOnce({ user: updatedUser });
    const user = userEvent.setup();

    renderProvider(store);
    expect(await screen.findByText('authenticated')).toBeInTheDocument();
    expect(screen.getByTestId('user-name')).toHaveTextContent('Ada Lovelace');

    await user.click(screen.getByRole('button', { name: 'Refresh profile' }));

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('Ada Byron Lovelace');
    });
    expect(getCurrentUserMock).toHaveBeenCalledTimes(2);
  });

  it('updates the profile and keeps the authenticated user in sync', async () => {
    const store = createAccessTokenStore({ refreshAccessToken: async () => 'token' });
    const updatedUser = { ...publicUser, name: 'Ada Byron Lovelace' };
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    updateCurrentUserMock.mockResolvedValue({ user: updatedUser });
    const user = userEvent.setup();

    renderProvider(store);
    expect(await screen.findByText('authenticated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Update profile' }));

    await waitFor(() => {
      expect(screen.getByTestId('user-name')).toHaveTextContent('Ada Byron Lovelace');
    });
    expect(updateCurrentUserMock).toHaveBeenCalledWith({
      name: 'Ada Byron Lovelace',
    });
  });

  it('clears local auth state after logout even when the API call fails', async () => {
    const refreshRequest = jest.fn(async () => 'restored-token');
    const store = createAccessTokenStore({ refreshAccessToken: refreshRequest });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    logoutAccountMock.mockRejectedValue(new ApiError(500, 'INTERNAL_SERVER_ERROR', 'Failed.'));
    const user = userEvent.setup();

    renderProvider(store);
    expect(await screen.findByText('authenticated')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText('unauthenticated')).toBeInTheDocument();
    expect(store.getAccessToken()).toBeNull();
    expect(logoutAccountMock).toHaveBeenCalledTimes(1);
    expect(toastErrorMock).not.toHaveBeenCalled();
  });
});
