import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth, type AuthContextValue, type AuthStatus } from '../context/AuthContext';
import { GuestRoute } from './GuestRoute';
import { RequireAuth } from './RequireAuth';

jest.mock('../context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const useAuthMock = jest.mocked(useAuth);

const publicUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function mockAuth(status: AuthStatus): void {
  const value: AuthContextValue = {
    status,
    user: status === 'authenticated' ? publicUser : null,
    login: jest.fn(),
    logout: jest.fn(),
    refreshProfile: jest.fn(),
    register: jest.fn(),
    updateProfile: jest.fn(),
  };

  useAuthMock.mockReturnValue(value);
}

function LoginProbe() {
  const location = useLocation();
  const state = location.state as { from?: string } | null;

  return <div>Login page from {state?.from ?? 'none'}</div>;
}

function renderRoutes(initialEntry: string, mode: 'guest' | 'protected') {
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        {mode === 'protected' ? (
          <>
            <Route element={<RequireAuth />}>
              <Route path="/profile" element={<div>Protected content</div>} />
            </Route>
            <Route path="/login" element={<LoginProbe />} />
          </>
        ) : (
          <>
            <Route element={<GuestRoute />}>
              <Route path="/login" element={<div>Guest content</div>} />
            </Route>
            <Route path="/notes" element={<div>Notes destination</div>} />
          </>
        )}
      </Routes>
    </MemoryRouter>,
  );
}

describe('RequireAuth', () => {
  it('shows a loader while the session is being restored', () => {
    mockAuth('loading');

    renderRoutes('/profile', 'protected');

    expect(screen.getByText('Restoring your session…')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to login and remembers the target', () => {
    mockAuth('unauthenticated');

    renderRoutes('/profile', 'protected');

    expect(screen.getByText('Login page from /profile')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders protected content for authenticated users', () => {
    mockAuth('authenticated');

    renderRoutes('/profile', 'protected');

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });
});

describe('GuestRoute', () => {
  it('shows a loader while checking the session', () => {
    mockAuth('loading');

    renderRoutes('/login', 'guest');

    expect(screen.getByText('Checking your session…')).toBeInTheDocument();
  });

  it('redirects authenticated users away from guest pages', () => {
    mockAuth('authenticated');

    renderRoutes('/login', 'guest');

    expect(screen.getByText('Notes destination')).toBeInTheDocument();
    expect(screen.queryByText('Guest content')).not.toBeInTheDocument();
  });

  it('renders guest pages for unauthenticated users', () => {
    mockAuth('unauthenticated');

    renderRoutes('/login', 'guest');

    expect(screen.getByText('Guest content')).toBeInTheDocument();
  });
});
