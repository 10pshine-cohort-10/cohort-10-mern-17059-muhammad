import { verify } from '@node-rs/argon2';
import { expect } from 'chai';
import { describe, it } from 'mocha';
import type {
  CreateRefreshTokenSessionInput,
  RefreshTokenSessionRepository,
} from '../src/repositories/refresh-token-session.repository.js';
import {
  DuplicateEmailError,
  type CreateUserInput,
  type UserCredentials,
  type UserProfile,
  type UserRepository,
} from '../src/repositories/user.repository.js';
import { createAuthService } from '../src/services/auth.service.js';
import { AppError } from '../src/utils/app-error.js';
import { hashPassword } from '../src/utils/password.js';
import { hashRefreshToken } from '../src/utils/tokens.js';
import type { LoginInput, RegisterInput } from '../src/validators/auth.validator.js';

const validInput: RegisterInput = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'CorrectHorseBattery1!',
};

const validLoginInput: LoginInput = {
  email: validInput.email,
  password: validInput.password,
};

class FakeUserRepository implements UserRepository {
  existingEmail: string | null = null;
  createError: Error | null = null;
  createdInput: CreateUserInput | null = null;
  loginUser: UserCredentials | null = null;
  loginError: Error | null = null;

  async emailExists(email: string): Promise<boolean> {
    return email === this.existingEmail;
  }

  async create(input: CreateUserInput): Promise<UserProfile> {
    this.createdInput = input;

    if (this.createError !== null) {
      throw this.createError;
    }

    return {
      id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
      name: input.name,
      email: input.email,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
  }

  async findForLogin(email: string): Promise<UserCredentials | null> {
    if (this.loginError !== null) {
      throw this.loginError;
    }

    return this.loginUser?.email === email ? this.loginUser : null;
  }
}

class FakeRefreshTokenSessionRepository implements RefreshTokenSessionRepository {
  createdInput: CreateRefreshTokenSessionInput | null = null;
  createError: Error | null = null;

  async create(input: CreateRefreshTokenSessionInput): Promise<void> {
    this.createdInput = input;

    if (this.createError !== null) {
      throw this.createError;
    }
  }
}

async function expectAppError(
  promise: Promise<unknown>,
  statusCode: number,
  code: string,
): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).to.be.instanceOf(AppError);

    const appError = error as AppError;
    expect(appError.statusCode).to.equal(statusCode);
    expect(appError.code).to.equal(code);

    return appError;
  }

  throw new Error(`Expected the operation to fail with ${code}.`);
}

describe('Auth service registration', () => {
  it('hashes the password and returns only public user information', async () => {
    const repository = new FakeUserRepository();
    const service = createAuthService(repository);

    const user = await service.register(validInput);

    expect(user).to.deep.equal({
      id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
      name: validInput.name,
      email: validInput.email,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(user).to.not.have.property('passwordHash');

    if (repository.createdInput === null) {
      throw new Error('Expected the repository to receive a create request.');
    }

    expect(repository.createdInput.passwordHash).to.match(/^\$argon2id\$/);
    expect(repository.createdInput.passwordHash).to.not.equal(validInput.password);
    expect(await verify(repository.createdInput.passwordHash, validInput.password)).to.equal(true);
  });

  it('rejects an email that already exists without hashing or creating a user', async () => {
    const repository = new FakeUserRepository();
    repository.existingEmail = validInput.email;
    const service = createAuthService(repository);

    await expectAppError(
      service.register(validInput),
      409,
      'EMAIL_ALREADY_EXISTS',
    );

    expect(repository.createdInput).to.equal(null);
  });

  it('maps a concurrent unique-constraint violation to a conflict', async () => {
    const repository = new FakeUserRepository();
    repository.createError = new DuplicateEmailError();
    const service = createAuthService(repository);

    await expectAppError(
      service.register(validInput),
      409,
      'EMAIL_ALREADY_EXISTS',
    );
  });

  it('propagates unexpected repository errors unchanged', async () => {
    const repository = new FakeUserRepository();
    const databaseError = new Error('database connection lost');
    repository.createError = databaseError;
    const service = createAuthService(repository);

    let caught: unknown;

    try {
      await service.register(validInput);
    } catch (error) {
      caught = error;
    }

    expect(caught).to.equal(databaseError);
  });
});

describe('Auth service login', () => {
  it('verifies the Argon2id password and creates a hashed refresh session', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const passwordHash = await hashPassword(validInput.password);
    repository.loginUser = {
      id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
      name: validInput.name,
      email: validInput.email,
      passwordHash,
    };
    const service = createAuthService(repository, sessions);

    const result = await service.login(validLoginInput);

    expect(result.user).to.deep.equal({
      id: repository.loginUser.id,
      name: repository.loginUser.name,
      email: repository.loginUser.email,
    });
    expect(result.accessToken).to.be.a('string').and.not.empty;
    expect(result.refreshToken).to.be.a('string').and.not.empty;
    expect(result.refreshTokenExpiresAt).to.be.instanceOf(Date);

    if (sessions.createdInput === null) {
      throw new Error('Expected a refresh-token session to be created.');
    }

    expect(sessions.createdInput.userId).to.equal(repository.loginUser.id);
    expect(sessions.createdInput.tokenHash).to.equal(hashRefreshToken(result.refreshToken));
    expect(sessions.createdInput.tokenHash).to.not.equal(result.refreshToken);
    expect(sessions.createdInput.expiresAt).to.equal(result.refreshTokenExpiresAt);
  });

  it('rejects an incorrect password with a generic error', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    repository.loginUser = {
      id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
      name: validInput.name,
      email: validInput.email,
      passwordHash: await hashPassword(validInput.password),
    };
    const service = createAuthService(repository, sessions);

    await expectAppError(
      service.login({ ...validLoginInput, password: 'WrongPassword123!' }),
      401,
      'INVALID_CREDENTIALS',
    );

    expect(sessions.createdInput).to.equal(null);
  });

  it('rejects an unknown email with the same generic error', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const service = createAuthService(repository, sessions);

    await expectAppError(service.login(validLoginInput), 401, 'INVALID_CREDENTIALS');

    expect(sessions.createdInput).to.equal(null);
  });

  it('propagates refresh-session creation errors unchanged', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const databaseError = new Error('session insert failed');
    repository.loginUser = {
      id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
      name: validInput.name,
      email: validInput.email,
      passwordHash: await hashPassword(validInput.password),
    };
    sessions.createError = databaseError;
    const service = createAuthService(repository, sessions);

    let caught: unknown;

    try {
      await service.login(validLoginInput);
    } catch (error) {
      caught = error;
    }

    expect(caught).to.equal(databaseError);
  });
});
