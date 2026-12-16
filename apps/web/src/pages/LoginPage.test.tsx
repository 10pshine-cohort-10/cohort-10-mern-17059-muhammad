import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { createAccessTokenStore } from '../lib/auth/access-token-store';
import { getCurrentUser, loginAccount } from '../features/auth/api/auth-api';
import { AuthProvider } from '../features/auth/context/AuthContext';
import { GuestRoute } from '../features/auth/routes/GuestRoute';
import { LoginPage } from './LoginPage';

jest.mock('../features/auth/api/auth-api', () => ({
  getCurrentUser: jest.fn(),
  loginAccount: jest.fn(),
  logoutAccount: jest.fn(),
  registerAccount: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const getCurrentUserMock = jest.mocked(getCurrentUser);
const loginAccountMock = jest.mocked(loginAccount);

const publicUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function renderLogin(initialEntries: Parameters<typeof MemoryRouter>[0]['initialEntries'] = [
  '/login',
]) {
  const store = createAccessTokenStore({
    refreshAccessToken: () =>
      Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'Session expired.')),
  });

  render(
    <AuthProvider store={store}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
          <Route path="/profile" element={<div>Profile destination</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

  return { store };
}

async function renderLoginForm(
  initialEntries?: Parameters<typeof MemoryRouter>[0]['initialEntries'],
) {
  const result = renderLogin(initialEntries);
  await screen.findByRole('heading', { name: 'Welcome back' });
  return result;
}

describe('LoginPage', () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
    loginAccountMock.mockReset();
  });

  it('shows required validation messages without calling the API', async () => {
    const user = userEvent.setup();
    await renderLoginForm();

    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(screen.getByText('Email is required.')).toBeInTheDocument();
    expect(screen.getByText('Password is required.')).toBeInTheDocument();
    expect(loginAccountMock).not.toHaveBeenCalled();
  });

  it('signs in, stores the access token in memory, and opens the protected page', async () => {
    const user = userEvent.setup();
    loginAccountMock.mockResolvedValue({
      user: { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      accessToken: 'login-token',
    });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    const { store } = await renderLoginForm();

    await user.type(screen.getByLabelText('Email'), '  ada@example.com ');
    await user.type(screen.getByLabelText('Password'), 'correct-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Profile destination')).toBeInTheDocument();
    expect(loginAccountMock).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'correct-password',
    });
    expect(store.getAccessToken()).toBe('login-token');
  });

  it('shows a safe error for invalid credentials', async () => {
    const user = userEvent.setup();
    loginAccountMock.mockRejectedValue(
      new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'),
    );
    await renderLoginForm();

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Email or password is incorrect.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeEnabled();
  });

  it('prefills the email and shows a notice after registration', async () => {
    await renderLoginForm([
      {
        pathname: '/login',
        state: {
          email: 'ada@example.com',
          notice: 'Your account is ready. Sign in with your new credentials.',
        },
      },
    ]);

    expect(screen.getByLabelText('Email')).toHaveValue('ada@example.com');
    expect(
      screen.getByText('Your account is ready. Sign in with your new credentials.'),
    ).toBeInTheDocument();
  });
});
