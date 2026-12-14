import { verify } from '@node-rs/argon2';
import { expect } from 'chai';
import { describe, it } from 'mocha';
import {
  DuplicateEmailError,
  type CreateUserInput,
  type UserProfile,
  type UserRepository,
} from '../src/repositories/user.repository.js';
import { createAuthService } from '../src/services/auth.service.js';
import { AppError } from '../src/utils/app-error.js';
import type { RegisterInput } from '../src/validators/auth.validator.js';

const validInput: RegisterInput = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'CorrectHorseBattery1!',
};

class FakeUserRepository implements UserRepository {
  existingEmail: string | null = null;
  createError: Error | null = null;
  createdInput: CreateUserInput | null = null;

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
}

async function expectRegistrationError(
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

  throw new Error(`Expected registration to fail with ${code}.`);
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

    await expectRegistrationError(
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

    await expectRegistrationError(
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
