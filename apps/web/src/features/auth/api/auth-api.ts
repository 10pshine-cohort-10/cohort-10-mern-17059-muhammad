import { apiClient } from '../../../lib/api/client';
import type {
  CurrentUserResponse,
  LoginInput,
  LoginResponse,
  RegisterInput,
  RegisterResponse,
  UpdateProfileInput,
  UpdateProfileResponse,
} from '../types';

export function registerAccount(input: RegisterInput): Promise<RegisterResponse> {
  return apiClient.post<RegisterResponse>('/v1/auth/register', input, { auth: false });
}

export function loginAccount(input: LoginInput): Promise<LoginResponse> {
  return apiClient.post<LoginResponse>('/v1/auth/login', input, { auth: false });
}

export function logoutAccount(): Promise<void> {
  return apiClient.post<void>('/v1/auth/logout', undefined, { auth: false });
}

export function getCurrentUser(signal?: AbortSignal): Promise<CurrentUserResponse> {
  return apiClient.get<CurrentUserResponse>('/v1/auth/me', { signal });
}

export function updateCurrentUser(
  input: UpdateProfileInput,
): Promise<UpdateProfileResponse> {
  return apiClient.patch<UpdateProfileResponse>('/v1/auth/me', input);
}
