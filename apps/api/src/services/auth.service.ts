import { randomUUID } from 'node:crypto';
import { getRefreshTokenExpiresAt } from '../config/auth.js';
import {
  refreshTokenSessionRepository,
  type RefreshTokenSessionRepository,
} from '../repositories/refresh-token-session.repository.js';
import {
  DuplicateEmailError,
  userRepository,
  type UserProfile,
  type UserRepository,
} from '../repositories/user.repository.js';
import type { PublicUser, UserSummary } from '../types/api.js';
import { AppError } from '../utils/app-error.js';
import { unauthenticatedError } from '../utils/auth-errors.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { createAccessToken, generateRefreshToken, hashRefreshToken } from '../utils/tokens.js';
import type {
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/auth.validator.js';

export interface LoginResult {
  user: UserSummary;
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface RefreshResult {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
}

export interface AuthService {
  register(input: RegisterInput): Promise<PublicUser>;
  login(input: LoginInput): Promise<LoginResult>;
  refresh(refreshToken: string | undefined): Promise<RefreshResult>;
  logout(refreshToken: string | undefined): Promise<void>;
  getCurrentUser(userId: string): Promise<PublicUser>;
  updateCurrentUser(userId: string, input: UpdateProfileInput): Promise<PublicUser>;
}

// A valid Argon2id hash of a throwaway value. Verifying it for unknown emails
// keeps the login response time close to the wrong-password path.
const dummyPasswordHash =
  '$argon2id$v=19$m=19456,t=2,p=1$Xp1vrZpm1yi2rvJeOEvTGQ$4FfGCWaiQfnBAAU5vBgzoVdShMG7MshvSBjqWb02qSo';

function emailAlreadyExistsError(): AppError {
  return new AppError(
    409,
    'EMAIL_ALREADY_EXISTS',
    'An account with this email address already exists.',
  );
}

function invalidCredentialsError(): AppError {
  return new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
}

function toPublicUser(user: UserProfile): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

export function createAuthService(
  users: UserRepository = userRepository,
  sessions: RefreshTokenSessionRepository = refreshTokenSessionRepository,
): AuthService {
  return {
    async register(input) {
      if (await users.emailExists(input.email)) {
        throw emailAlreadyExistsError();
      }

      const passwordHash = await hashPassword(input.password);

      try {
        const user = await users.create({
          name: input.name,
          email: input.email,
          passwordHash,
        });

        return toPublicUser(user);
      } catch (error) {
        if (error instanceof DuplicateEmailError) {
          throw emailAlreadyExistsError();
        }

        throw error;
      }
    },

    async login(input) {
      const user = await users.findForLogin(input.email);

      if (user === null) {
        await verifyPassword(dummyPasswordHash, input.password);
        throw invalidCredentialsError();
      }

      const passwordMatches = await verifyPassword(user.passwordHash, input.password);

      if (!passwordMatches) {
        throw invalidCredentialsError();
      }

      const refreshToken = generateRefreshToken();
      const refreshTokenExpiresAt = getRefreshTokenExpiresAt();
      const accessToken = await createAccessToken(user.id);

      await sessions.create({
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: refreshTokenExpiresAt,
      });

      return {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
        },
        accessToken,
        refreshToken,
        refreshTokenExpiresAt,
      };
    },

    async refresh(refreshToken) {
      if (refreshToken === undefined || refreshToken.length === 0) {
        throw unauthenticatedError();
      }

      const replacementToken = generateRefreshToken();
      const replacementExpiresAt = getRefreshTokenExpiresAt();
      const outcome = await sessions.rotate({
        tokenHash: hashRefreshToken(refreshToken),
        replacementTokenHash: hashRefreshToken(replacementToken),
        replacementExpiresAt,
      });

      if (outcome.status !== 'rotated') {
        throw unauthenticatedError();
      }

      const accessToken = await createAccessToken(outcome.userId);

      return {
        accessToken,
        refreshToken: replacementToken,
        refreshTokenExpiresAt: replacementExpiresAt,
      };
    },

    async logout(refreshToken) {
      if (refreshToken === undefined || refreshToken.length === 0) {
        return;
      }

      await sessions.revokeFamilyByTokenHash(hashRefreshToken(refreshToken));
    },

    async getCurrentUser(userId) {
      const user = await users.findById(userId);

      if (user === null) {
        throw unauthenticatedError();
      }

      return toPublicUser(user);
    },

    async updateCurrentUser(userId, input) {
      const user = await users.updateName(userId, input.name);

      if (user === null) {
        throw unauthenticatedError();
      }

      return toPublicUser(user);
    },
  };
}

export const authService = createAuthService();
