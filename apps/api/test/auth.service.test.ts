import { verify } from '@node-rs/argon2';
import { expect } from 'chai';
import { jwtVerify } from 'jose';
import { describe, it } from 'mocha';
import {
  type CreateRefreshTokenSessionInput,
  type RefreshTokenRotationOutcome,
  type RefreshTokenSessionRepository,
  type RotateRefreshTokenInput,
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
import { env } from '../src/config/env.js';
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

const userId = '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11';
const familyId = '6f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a12';

class FakeUserRepository implements UserRepository {
  existingEmail: string | null = null;
  createError: Error | null = null;
  createdInput: CreateUserInput | null = null;
  loginUser: UserCredentials | null = null;
  loginError: Error | null = null;
  profileUser: UserProfile | null = null;
  profileError: Error | null = null;
  requestedUserId: string | null = null;
  updatedName: string | null = null;

  async emailExists(email: string): Promise<boolean> {
    return email === this.existingEmail;
  }

  async create(input: CreateUserInput): Promise<UserProfile> {
    this.createdInput = input;

    if (this.createError !== null) {
      throw this.createError;
    }

    return {
      id: userId,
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

  async findById(id: string): Promise<UserProfile | null> {
    this.requestedUserId = id;

    if (this.profileError !== null) {
      throw this.profileError;
    }

    return this.profileUser?.id === id ? this.profileUser : null;
  }

  async updateName(id: string, name: string): Promise<UserProfile | null> {
    this.requestedUserId = id;
    this.updatedName = name;

    if (this.profileError !== null) {
      throw this.profileError;
    }

    if (this.profileUser?.id !== id) {
      return null;
    }

    this.profileUser = { ...this.profileUser, name };

    return this.profileUser;
  }
}

class FakeRefreshTokenSessionRepository implements RefreshTokenSessionRepository {
  createdInput: CreateRefreshTokenSessionInput | null = null;
  createError: Error | null = null;
  rotateInput: RotateRefreshTokenInput | null = null;
  rotateOutcome: RefreshTokenRotationOutcome = { status: 'invalid' };
  rotateError: Error | null = null;
  revokedTokenHash: string | null = null;
  revokeError: Error | null = null;

  async create(input: CreateRefreshTokenSessionInput): Promise<void> {
    this.createdInput = input;

    if (this.createError !== null) {
      throw this.createError;
    }
  }

  async rotate(input: RotateRefreshTokenInput): Promise<RefreshTokenRotationOutcome> {
    this.rotateInput = input;

    if (this.rotateError !== null) {
      throw this.rotateError;
    }

    return this.rotateOutcome;
  }

  async revokeFamilyByTokenHash(tokenHash: string): Promise<void> {
    this.revokedTokenHash = tokenHash;

    if (this.revokeError !== null) {
      throw this.revokeError;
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

function passwordUser(): UserCredentials {
  return {
    id: userId,
    name: validInput.name,
    email: validInput.email,
    passwordHash: '',
  };
}

describe('Auth service registration', () => {
  it('hashes the password and returns only public user information', async () => {
    const repository = new FakeUserRepository();
    const service = createAuthService(repository);

    const user = await service.register(validInput);

    expect(user).to.deep.equal({
      id: userId,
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
    repository.loginUser = {
      ...passwordUser(),
      passwordHash: await hashPassword(validInput.password),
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
    expect(sessions.createdInput.familyId).to.match(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(sessions.createdInput.tokenHash).to.equal(hashRefreshToken(result.refreshToken));
    expect(sessions.createdInput.tokenHash).to.not.equal(result.refreshToken);
    expect(sessions.createdInput.expiresAt).to.equal(result.refreshTokenExpiresAt);
  });

  it('rejects an incorrect password with a generic error', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    repository.loginUser = {
      ...passwordUser(),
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
      ...passwordUser(),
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

describe('Auth service refresh', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    sessions.rotateOutcome = { status: 'rotated', userId, familyId };
    const service = createAuthService(repository, sessions);

    const result = await service.refresh('presented-refresh-token');

    expect(result.accessToken).to.be.a('string').and.not.empty;
    expect(result.refreshToken).to.be.a('string').and.not.empty;
    expect(result.refreshTokenExpiresAt).to.be.instanceOf(Date);

    if (sessions.rotateInput === null) {
      throw new Error('Expected the repository to rotate a session.');
    }

    expect(sessions.rotateInput.tokenHash).to.equal(
      hashRefreshToken('presented-refresh-token'),
    );
    expect(sessions.rotateInput.tokenHash).to.not.equal('presented-refresh-token');
    expect(sessions.rotateInput.replacementTokenHash).to.equal(
      hashRefreshToken(result.refreshToken),
    );
    expect(sessions.rotateInput.replacementExpiresAt).to.equal(result.refreshTokenExpiresAt);

    const { payload } = await jwtVerify(
      result.accessToken,
      new TextEncoder().encode(env.JWT_SECRET),
      {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      },
    );

    expect(payload.sub).to.equal(userId);
  });

  it('rejects a missing refresh token without touching the repository', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const service = createAuthService(repository, sessions);

    await expectAppError(service.refresh(undefined), 401, 'UNAUTHORIZED');

    expect(sessions.rotateInput).to.equal(null);
  });

  it('rejects an unknown or expired refresh token', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    sessions.rotateOutcome = { status: 'invalid' };
    const service = createAuthService(repository, sessions);

    await expectAppError(service.refresh('unknown-token'), 401, 'UNAUTHORIZED');
  });

  it('rejects a reused refresh token with the same generic error', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    sessions.rotateOutcome = { status: 'reused' };
    const service = createAuthService(repository, sessions);

    await expectAppError(service.refresh('revoked-token'), 401, 'UNAUTHORIZED');
  });

  it('propagates rotation database errors unchanged', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const databaseError = new Error('rotation failed');
    sessions.rotateError = databaseError;
    const service = createAuthService(repository, sessions);

    let caught: unknown;

    try {
      await service.refresh('presented-refresh-token');
    } catch (error) {
      caught = error;
    }

    expect(caught).to.equal(databaseError);
  });
});

describe('Auth service logout', () => {
  it('revokes the family for the presented refresh token hash', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const service = createAuthService(repository, sessions);

    await service.logout('presented-refresh-token');

    expect(sessions.revokedTokenHash).to.equal(hashRefreshToken('presented-refresh-token'));
  });

  it('is a no-op when no refresh token is present', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const service = createAuthService(repository, sessions);

    await service.logout(undefined);

    expect(sessions.revokedTokenHash).to.equal(null);
  });

  it('propagates revocation database errors unchanged', async () => {
    const repository = new FakeUserRepository();
    const sessions = new FakeRefreshTokenSessionRepository();
    const databaseError = new Error('revocation failed');
    sessions.revokeError = databaseError;
    const service = createAuthService(repository, sessions);

    let caught: unknown;

    try {
      await service.logout('presented-refresh-token');
    } catch (error) {
      caught = error;
    }

    expect(caught).to.equal(databaseError);
  });
});

describe('Auth service current user', () => {
  it('returns only the public profile for an existing user', async () => {
    const repository = new FakeUserRepository();
    repository.profileUser = {
      id: userId,
      name: validInput.name,
      email: validInput.email,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const service = createAuthService(repository);

    const user = await service.getCurrentUser(userId);

    expect(repository.requestedUserId).to.equal(userId);
    expect(user).to.deep.equal({
      id: userId,
      name: validInput.name,
      email: validInput.email,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(user).to.not.have.property('passwordHash');
  });

  it('rejects a token whose user no longer exists', async () => {
    const repository = new FakeUserRepository();
    const service = createAuthService(repository);

    await expectAppError(service.getCurrentUser(userId), 401, 'UNAUTHORIZED');
  });
});

describe('Auth service profile update', () => {
  it('updates only the authenticated user name and returns the public profile', async () => {
    const repository = new FakeUserRepository();
    repository.profileUser = {
      id: userId,
      name: 'Ada Lovelace',
      email: validInput.email,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    };
    const service = createAuthService(repository);

    const user = await service.updateCurrentUser(userId, { name: 'Grace Hopper' });

    expect(repository.requestedUserId).to.equal(userId);
    expect(repository.updatedName).to.equal('Grace Hopper');
    expect(user).to.deep.equal({
      id: userId,
      name: 'Grace Hopper',
      email: validInput.email,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(user).to.not.have.property('passwordHash');
  });

  it('rejects a profile update for a user that no longer exists', async () => {
    const repository = new FakeUserRepository();
    const service = createAuthService(repository);

    await expectAppError(
      service.updateCurrentUser(userId, { name: 'Grace Hopper' }),
      401,
      'UNAUTHORIZED',
    );
  });
});
