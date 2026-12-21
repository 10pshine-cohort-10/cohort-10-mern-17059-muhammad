import { verify } from '@node-rs/argon2';
import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';
import type { UserRepository } from '../src/repositories/user.repository.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createApiRouter } from '../src/routes/index.js';
import { createAuthService, type AuthService } from '../src/services/auth.service.js';

const app = createApp();
const TEST_EMAIL_PREFIX = `registration-test-${process.pid}-`;
const validPassword = 'CorrectHorseBattery1!';
let emailCounter = 0;

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

async function removeTestUsers(): Promise<void> {
  await prisma.user.deleteMany({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
  });
}

describe('POST /api/v1/auth/register', () => {
  beforeEach(async () => {
    await removeTestUsers();
  });

  after(async () => {
    await removeTestUsers();
    await prisma.$disconnect();
  });

  it('registers a user, normalizes the email, and returns public information only', async () => {
    const email = nextEmail();

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: '  Ada Lovelace  ',
        email: `  ${email.toUpperCase()}  `,
        password: validPassword,
      })
      .expect(201);

    expect(response.body.user).to.have.all.keys('id', 'name', 'email', 'createdAt');
    expect(response.body.user).to.include({
      name: 'Ada Lovelace',
      email,
    });
    expect(response.body.user.id).to.be.a('string').and.not.empty;
    expect(response.body.user.createdAt).to.be.a('string');
    expect(response.text).to.not.include(validPassword);

    const storedUser = await prisma.user.findUnique({ where: { email } });

    if (storedUser === null) {
      throw new Error('Expected the registered user to be stored.');
    }

    expect(storedUser.passwordHash).to.match(/^\$argon2id\$/);
    expect(storedUser.passwordHash).to.not.equal(validPassword);
    expect(await verify(storedUser.passwordHash, validPassword)).to.equal(true);
  });

  it('rejects an invalid email address', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Ada Lovelace',
        email: 'not-an-email',
        password: validPassword,
      })
      .expect(400);

    expect(response.body.error).to.include({
      code: 'VALIDATION_ERROR',
      message: 'Please check the submitted information.',
    });
    expect(response.body.error.details).to.deep.include({
      field: 'email',
      message: 'Enter a valid email address.',
    });
  });

  it('rejects missing fields', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({})
      .expect(400);

    expect(response.body.error.code).to.equal('VALIDATION_ERROR');

    const fields = (response.body.error.details as Array<{ field: string }>).map(
      (detail) => detail.field,
    );

    expect(fields).to.have.members(['name', 'email', 'password']);
  });

  it('rejects a password that does not meet the policy', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Ada Lovelace',
        email: nextEmail(),
        password: 'too-short',
      })
      .expect(400);

    expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    expect(response.body.error.details).to.deep.include({
      field: 'password',
      message: 'Password must be at least 12 characters.',
    });
  });

  it('rejects unknown fields', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        name: 'Ada Lovelace',
        email: nextEmail(),
        password: validPassword,
        role: 'admin',
      })
      .expect(400);

    expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    expect(response.body.error.details).to.deep.include({
      field: 'body',
      message: 'Unrecognized key: "role"',
    });
  });

  it('rejects a duplicate email address regardless of letter case', async () => {
    const email = nextEmail();
    const credentials = {
      name: 'Ada Lovelace',
      email,
      password: validPassword,
    };

    await request(app).post('/api/v1/auth/register').send(credentials).expect(201);

    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({
        ...credentials,
        email: `  ${email.toUpperCase()}  `,
      })
      .expect(409);

    expect(response.body.error).to.deep.equal({
      code: 'EMAIL_ALREADY_EXISTS',
      message: 'An account with this email address already exists.',
      details: [],
    });
    expect(await prisma.user.count({ where: { email } })).to.equal(1);
  });

  it('handles concurrent duplicate registrations safely', async () => {
    const concurrentApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          registerRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 100 }),
        }),
      }),
    });
    const email = nextEmail();
    const credentials = {
      name: 'Ada Lovelace',
      email,
      password: validPassword,
    };

    const responses = await Promise.all([
      request(concurrentApp).post('/api/v1/auth/register').send(credentials),
      request(concurrentApp).post('/api/v1/auth/register').send(credentials),
    ]);

    expect(responses.map((response) => response.status).sort()).to.deep.equal([201, 409]);
    expect(await prisma.user.count({ where: { email } })).to.equal(1);
  });

  it('does not expose database failures', async () => {
    const failingRepository: UserRepository = {
      emailExists: async () => false,
      create: async () => {
        throw new Error('secret database details');
      },
      findForLogin: async () => null,
      findById: async () => null,
      updateName: async () => null,
    };
    const failingApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: createAuthService(failingRepository),
        }),
      }),
    });

    const response = await request(failingApp)
      .post('/api/v1/auth/register')
      .send({
        name: 'Ada Lovelace',
        email: nextEmail(),
        password: validPassword,
      })
      .expect(500);

    expect(response.body).to.deep.equal({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        details: [],
      },
    });
    expect(response.text).to.not.include('secret database details');
  });

  it('rate limits repeated registration attempts', async () => {
    const stubService: AuthService = {
      register: async (input) => ({
        id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
        name: input.name,
        email: input.email,
        createdAt: '2026-01-01T00:00:00.000Z',
      }),
      login: async () => {
        throw new Error('Not used by this test.');
      },
      refresh: async () => {
        throw new Error('Not used by this test.');
      },
      logout: async () => {
        throw new Error('Not used by this test.');
      },
      getCurrentUser: async () => {
        throw new Error('Not used by this test.');
      },
      updateCurrentUser: async () => {
        throw new Error('Not used by this test.');
      },
    };
    const limitedApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: stubService,
          registerRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 2 }),
        }),
      }),
    });
    const credentials = {
      name: 'Ada Lovelace',
      email: nextEmail(),
      password: validPassword,
    };

    await request(limitedApp).post('/api/v1/auth/register').send(credentials).expect(201);
    await request(limitedApp).post('/api/v1/auth/register').send(credentials).expect(201);

    const response = await request(limitedApp)
      .post('/api/v1/auth/register')
      .send(credentials)
      .expect(429);

    expect(response.body.error).to.deep.equal({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
      details: [],
    });
  });
});
