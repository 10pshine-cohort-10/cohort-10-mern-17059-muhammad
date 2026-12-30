import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import {
  useAuth,
  type AuthContextValue,
} from '../features/auth/context/AuthContext';
import type { PublicUser } from '../features/auth/types';
import { ProfilePage } from './ProfilePage';

jest.mock('../components/AppHeader', () => ({
  AppHeader: () => <header>Notes App</header>,
}));

jest.mock('../features/auth/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const useAuthMock = jest.mocked(useAuth);
const toastSuccessMock = jest.mocked(toast.success);

const publicUser: PublicUser = {
  id: 'user-1',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-01-01T00:00:00.000Z',
};

function mockAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  const value: AuthContextValue = {
    login: jest.fn(),
    logout: jest.fn(),
    refreshProfile: jest.fn().mockResolvedValue(publicUser),
    register: jest.fn(),
    status: 'authenticated',
    updateProfile: jest.fn(),
    user: publicUser,
    ...overrides,
  };
  useAuthMock.mockReturnValue(value);
  return value;
}

function renderProfile() {
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>,
  );
}

describe('ProfilePage', () => {
  beforeEach(() => {
    useAuthMock.mockReset();
    toastSuccessMock.mockReset();
  });

  it('loads the profile details from the current-user endpoint and shows a loading state', async () => {
    let resolveProfile: (user: PublicUser) => void = () => undefined;
    const refreshProfile = jest.fn(
      () =>
        new Promise<PublicUser>((resolve) => {
          resolveProfile = resolve;
        }),
    );
    mockAuth({ refreshProfile });

    renderProfile();

    expect(screen.getByText('Loading profile…')).toBeInTheDocument();
    expect(refreshProfile).toHaveBeenCalledWith(expect.any(AbortSignal));

    resolveProfile(publicUser);

    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Ada Lovelace');
  });

  it('saves a trimmed display name and updates the rendered profile', async () => {
    const user = userEvent.setup();
    const updatedUser = { ...publicUser, name: 'Ada Byron Lovelace' };
    const updateProfile = jest.fn().mockResolvedValue(updatedUser);
    mockAuth({ updateProfile });

    renderProfile();
    await screen.findByDisplayValue('Ada Lovelace');

    const nameInput = screen.getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, '  Ada Byron Lovelace  ');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateProfile).toHaveBeenCalledWith({ name: 'Ada Byron Lovelace' });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Profile updated.');
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Byron Lovelace' }),
    ).toBeInTheDocument();
    expect(nameInput).toHaveValue('Ada Byron Lovelace');
  });

  it('validates the name before calling the API', async () => {
    const user = userEvent.setup();
    const { updateProfile } = mockAuth();

    renderProfile();
    await screen.findByDisplayValue('Ada Lovelace');

    await user.clear(screen.getByLabelText('Name'));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(screen.getByText('Name is required.')).toBeInTheDocument();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('shows server field validation errors without losing the user name', async () => {
    const user = userEvent.setup();
    const updateProfile = jest.fn().mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Please check the submitted information.', [
        { field: 'name', message: 'Name must be at most 100 characters.' },
      ]),
    );
    mockAuth({ updateProfile });

    renderProfile();
    await screen.findByDisplayValue('Ada Lovelace');

    const nameInput = screen.getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'A new name');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(
      await screen.findByText('Name must be at most 100 characters.'),
    ).toBeInTheDocument();
    expect(nameInput).toHaveValue('A new name');
    expect(
      screen.getByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
  });

  it('shows a form error when the profile update fails unexpectedly', async () => {
    const user = userEvent.setup();
    const updateProfile = jest
      .fn()
      .mockRejectedValue(new ApiError(500, 'INTERNAL_SERVER_ERROR', 'Internal error.'));
    mockAuth({ updateProfile });

    renderProfile();
    await screen.findByDisplayValue('Ada Lovelace');

    const nameInput = screen.getByLabelText('Name');
    await user.clear(nameInput);
    await user.type(nameInput, 'Grace Hopper');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'The server could not complete your request. Please try again shortly.',
    );
  });

  it('shows a load error and retries fetching the profile', async () => {
    const user = userEvent.setup();
    const refreshProfile = jest
      .fn()
      .mockRejectedValueOnce(
        new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
      )
      .mockResolvedValueOnce(publicUser);
    mockAuth({ refreshProfile });

    renderProfile();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    );

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(refreshProfile).toHaveBeenCalledTimes(2);
  });
});
