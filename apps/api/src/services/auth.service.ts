import type { PublicUser } from '../types/api.js';
import type { RegisterInput } from '../validators/auth.validator.js';
import {
  DuplicateEmailError,
  userRepository,
  type UserRepository,
} from '../repositories/user.repository.js';
import { AppError } from '../utils/app-error.js';
import { hashPassword } from '../utils/password.js';

export interface AuthService {
  register(input: RegisterInput): Promise<PublicUser>;
}

function emailAlreadyExistsError(): AppError {
  return new AppError(
    409,
    'EMAIL_ALREADY_EXISTS',
    'An account with this email address already exists.',
  );
}

export function createAuthService(repository: UserRepository = userRepository): AuthService {
  return {
    async register(input) {
      if (await repository.emailExists(input.email)) {
        throw emailAlreadyExistsError();
      }

      const passwordHash = await hashPassword(input.password);

      try {
        const user = await repository.create({
          name: input.name,
          email: input.email,
          passwordHash,
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          createdAt: user.createdAt.toISOString(),
        };
      } catch (error) {
        if (error instanceof DuplicateEmailError) {
          throw emailAlreadyExistsError();
        }

        throw error;
      }
    },
  };
}

export const authService = createAuthService();
