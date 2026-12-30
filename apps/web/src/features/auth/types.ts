export interface UserSummary {
  email: string;
  id: string;
  name: string;
}

export interface PublicUser extends UserSummary {
  createdAt: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  name: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: UserSummary;
}

export interface RegisterResponse {
  user: PublicUser;
}

export interface CurrentUserResponse {
  user: PublicUser;
}

export interface UpdateProfileInput {
  name: string;
}

export type UpdateProfileResponse = CurrentUserResponse;
