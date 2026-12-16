import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ApiError } from '../lib/api';
import { createAccessTokenStore } from '../lib/auth/access-token-store';
import {
  getCurrentUser,
  loginAccount,
  registerAccount,
} from '../features/auth/api/auth-api';
import { AuthProvider } from '../features/auth/context/AuthContext';
import { GuestRoute } from '../features/auth/routes/GuestRoute';
import { RegisterPage } from './RegisterPage';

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
const registerAccountMock = jest.mocked(registerAccount);

const publicUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function LoginDestination() {
  const location = useLocation();
  const state = location.state as { notice?: string } | null;

  return <div>Login destination: {state?.notice ?? 'no notice'}</div>;
}

function renderRegister() {
  const store = createAccessTokenStore({
    refreshAccessToken: () =>
      Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'Session expired.')),
  });

  render(
    <AuthProvider store={store}>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route path="/login" element={<LoginDestination />} />
          <Route path="/profile" element={<div>Profile destination</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

  return { store };
}

async function renderRegisterForm() {
  const result = renderRegister();
  await screen.findByRole('heading', { name: 'Create your account' });
  return result;
}

describe('RegisterPage', () => {
  beforeEach(() => {
    getCurrentUserMock.mockReset();
    loginAccountMock.mockReset();
    registerAccountMock.mockReset();
  });

  it('validates password length and confirmation before submitting', async () => {
    const user = userEvent.setup();
    await renderRegisterForm();

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.type(screen.getByLabelText('Confirm password'), 'different');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Password must be at least 12 characters.')).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match.')).toBeInTheDocument();
    expect(registerAccountMock).not.toHaveBeenCalled();
  });

  it('registers, signs in automatically, and opens the protected page', async () => {
    const user = userEvent.setup();
    registerAccountMock.mockResolvedValue({ user: publicUser });
    loginAccountMock.mockResolvedValue({
      user: { id: 'user-1', name: 'Ada Lovelace', email: 'ada@example.com' },
      accessToken: 'register-token',
    });
    getCurrentUserMock.mockResolvedValue({ user: publicUser });
    const { store } = await renderRegisterForm();

    await user.type(screen.getByLabelText('Name'), '  Ada Lovelace ');
    await user.type(screen.getByLabelText('Email'), ' ada@example.com ');
    await user.type(screen.getByLabelText('Password'), 'a-sufficiently-long-password');
    await user.type(screen.getByLabelText('Confirm password'), 'a-sufficiently-long-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Profile destination')).toBeInTheDocument();
    expect(registerAccountMock).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'a-sufficiently-long-password',
    });
    expect(loginAccountMock).toHaveBeenCalledWith({
      email: 'ada@example.com',
      password: 'a-sufficiently-long-password',
    });
    expect(store.getAccessToken()).toBe('register-token');
  });

  it('sends the user to sign in when automatic sign-in fails after registration', async () => {
    const user = userEvent.setup();
    registerAccountMock.mockResolvedValue({ user: publicUser });
    loginAccountMock.mockRejectedValue(
      new ApiError(429, 'RATE_LIMITED', 'Too many login attempts.'),
    );
    const { store } = await renderRegisterForm();

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'a-sufficiently-long-password');
    await user.type(screen.getByLabelText('Confirm password'), 'a-sufficiently-long-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText(
        'Login destination: Your account is ready. Sign in with your new credentials.',
      ),
    ).toBeInTheDocument();
    expect(store.getAccessToken()).toBeNull();
  });

  it('shows the duplicate email error from the API', async () => {
    const user = userEvent.setup();
    registerAccountMock.mockRejectedValue(
      new ApiError(409, 'EMAIL_ALREADY_EXISTS', 'Email is already registered.'),
    );
    await renderRegisterForm();

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'a-sufficiently-long-password');
    await user.type(screen.getByLabelText('Confirm password'), 'a-sufficiently-long-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('An account with this email already exists.'),
    ).toBeInTheDocument();
    expect(loginAccountMock).not.toHaveBeenCalled();
  });
});
