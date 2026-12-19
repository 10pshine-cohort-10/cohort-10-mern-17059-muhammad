import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { accessTokenStore as defaultAccessTokenStore } from '../../../lib/api/client';
import type { AccessTokenStore } from '../../../lib/auth/access-token-store';
import { getCurrentUser, loginAccount, logoutAccount, registerAccount, updateCurrentUser } from '../api/auth-api';
import type {
  LoginInput,
  PublicUser,
  RegisterInput,
  UpdateProfileInput,
} from '../types';

export type AuthStatus = 'authenticated' | 'loading' | 'unauthenticated';

export interface AuthContextValue {
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: (signal?: AbortSignal) => Promise<PublicUser>;
  register: (input: RegisterInput) => Promise<boolean>;
  status: AuthStatus;
  updateProfile: (input: UpdateProfileInput) => Promise<PublicUser>;
  user: PublicUser | null;
}

interface AuthState {
  status: AuthStatus;
  user: PublicUser | null;
}

interface AuthProviderProps {
  children: ReactNode;
  store?: AccessTokenStore;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({
  children,
  store = defaultAccessTokenStore,
}: AuthProviderProps) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  const stateRef = useRef(state);
  const loggingOutRef = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    let cancelled = false;

    async function restoreSession(): Promise<void> {
      try {
        const token = await store.refresh();

        if (cancelled) {
          return;
        }

        if (token === null) {
          setState({ status: 'unauthenticated', user: null });
          return;
        }

        const { user } = await getCurrentUser();

        if (!cancelled) {
          setState({ status: 'authenticated', user });
        }
      } catch {
        store.clear();

        if (!cancelled) {
          setState({ status: 'unauthenticated', user: null });
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, [store]);

  useEffect(() => {
    return store.subscribe(() => {
      if (store.getAccessToken() !== null || loggingOutRef.current) {
        return;
      }

      if (stateRef.current.status === 'authenticated') {
        setState({ status: 'unauthenticated', user: null });
        toast.error('Your session has expired. Please sign in again.');
      }
    });
  }, [store]);

  const login = useCallback(
    async (input: LoginInput): Promise<void> => {
      const result = await loginAccount(input);

      store.setAccessToken(result.accessToken);

      try {
        const { user } = await getCurrentUser();
        setState({ status: 'authenticated', user });
      } catch (error) {
        store.clear();
        throw error;
      }
    },
    [store],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<boolean> => {
      await registerAccount(input);

      try {
        const result = await loginAccount({ email: input.email, password: input.password });
        store.setAccessToken(result.accessToken);
        const { user } = await getCurrentUser();
        setState({ status: 'authenticated', user });
        return true;
      } catch {
        store.clear();
        return false;
      }
    },
    [store],
  );

  const logout = useCallback(async (): Promise<void> => {
    loggingOutRef.current = true;

    try {
      await logoutAccount();
    } finally {
      store.clear();
      setState({ status: 'unauthenticated', user: null });
      loggingOutRef.current = false;
    }
  }, [store]);

  const refreshProfile = useCallback(async (signal?: AbortSignal): Promise<PublicUser> => {
    const { user } = await getCurrentUser(signal);

    setState({ status: 'authenticated', user });

    return user;
  }, []);

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<PublicUser> => {
      const { user } = await updateCurrentUser(input);

      setState({ status: 'authenticated', user });

      return user;
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      login,
      logout,
      refreshProfile,
      register,
      updateProfile,
    }),
    [state, login, logout, refreshProfile, register, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (context === null) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }

  return context;
}
