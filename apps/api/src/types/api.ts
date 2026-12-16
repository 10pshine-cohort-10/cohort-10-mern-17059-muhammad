export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  uptimeSeconds: number;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

export interface PublicUser extends UserSummary {
  createdAt: string;
}

export interface RegisterResponse {
  user: PublicUser;
}

export interface LoginResponse {
  user: UserSummary;
  accessToken: string;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface CurrentUserResponse {
  user: PublicUser;
}

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
}
