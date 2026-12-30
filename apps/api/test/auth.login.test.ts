import { expect } from 'chai';
import { jwtVerify } from 'jose';
import { after, beforeEach, describe, it } from 'mocha';
import request, { type Response } from 'supertest';
import { createApp } from '../src/app.js';
import { refreshCookie } from '../src/config/auth.js';
import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';
import type { RefreshTokenSessionRepository } from '../src/repositories/refresh-token-session.repository.js';
import { userRepository, type UserRepository } from '../src/repositories/user.repository.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createApiRouter } from '../src/routes/index.js';
import { createAuthService, type AuthService } from '../src/services/auth.service.js';
import { hashPassword } from '../src/utils/password.js';
import { hashRefreshToken } from '../src/utils/tokens.js';

const TEST_EMAIL_PREFIX = `login-test-${process.pid}-`;
const validPassword = 'CorrectHorseBattery1!';
const invalidCredentialsBody = {
  error: {
    code: 'INVALID_CREDENTIALS',
    message: 'Invalid email or password.',
    details: [],
  },
};
let emailCounter = 0;

const loginApp = createApp({
  apiRouter: createApiRouter({
    authRouter: createAuthRouter({
      loginRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 100 }),
    }),
  }),
});

interface TestUser {
  id: string;
  name: string;
  email: string;
  password: string;
}

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

async function createTestUser(
  overrides: { name?: string; email?: string; password?: string } = {},
): Promise<TestUser> {
  const name = overrides.name ?? 'Ada Lovelace';
  const email = overrides.email ?? nextEmail();
  const password = overrides.password ?? validPassword;

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash: await hashPassword(password),
    },
    select: {
      id: true,
      name: true,
      email: true,
    },
  });

  return { ...user, password };
}

async function removeTestUsers(): Promise<void> {
  await prisma.user.deleteMany({
    where: { email: { startsWith: TEST_EMAIL_PREFIX } },
  });
}

function getSetCookie(response: Response): string {
  const value: unknown = response.headers['set-cookie'];

  if (Array.isArray(value)) {
    const first: unknown = value[0];

    if (typeof first === 'string') {
      return first;
    }
  }

  if (typeof value === 'string') {
    return value;
  }

  throw new Error('Expected a Set-Cookie header.');
}

function getCookieValue(setCookie: string, name: string): string {
  const pair = setCookie.split(';', 1)[0];
  const prefix = `${name}=`;

  if (pair === undefined || !pair.startsWith(prefix)) {
    throw new Error(`Expected a ${name} cookie.`);
  }

  return decodeURIComponent(pair.slice(prefix.length));
}

function loginRequest(email: string, password: string) {
  return request(loginApp).post('/api/v1/auth/login').send({ email, password });
}

describe('POST /api/v1/auth/login', () => {
  beforeEach(async () => {
    await removeTestUsers();
  });

  after(async () => {
    await removeTestUsers();
    await prisma.$disconnect();
  });

  it('logs in, normalizes the email, and returns only user data and an access token', async () => {
    const user = await createTestUser();

    const response = await loginRequest(`  ${user.email.toUpperCase()}  `, user.password).expect(200);

    expect(response.body).to.have.all.keys('user', 'accessToken');
    expect(response.body.user).to.deep.equal({
      id: user.id,
      name: user.name,
      email: user.email,
    });
    expect(response.body.accessToken).to.be.a('string').and.not.empty;
    expect(response.body).to.not.have.property('refreshToken');
    expect(response.headers['cache-control']).to.equal('no-store');

    const setCookie = getSetCookie(response);
    const refreshToken = getCookieValue(setCookie, refreshCookie.name);

    expect(refreshToken).to.be.a('string').and.not.empty;
    expect(refreshToken).to.not.equal(response.body.accessToken);
    expect(response.text).to.not.include(refreshToken);
    expect(setCookie.toLowerCase()).to.include('httponly');
    expect(setCookie.toLowerCase()).to.include('samesite=lax');
    expect(setCookie.toLowerCase()).to.include('path=/api/v1/auth');
    expect(setCookie.toLowerCase()).to.include(
      `max-age=${env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60}`,
    );
  });

  it('issues a valid JWT with the expected claims and configured lifetime', async () => {
    const user = await createTestUser();

    const response = await loginRequest(user.email, user.password).expect(200);
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload, protectedHeader } = await jwtVerify(
      response.body.accessToken as string,
      secret,
      {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      },
    );

    expect(protectedHeader).to.include({ alg: 'HS256', typ: 'JWT' });
    expect(payload).to.have.all.keys('sub', 'jti', 'iss', 'aud', 'iat', 'exp');
    expect(payload.sub).to.equal(user.id);
    expect(payload.iss).to.equal(env.JWT_ISSUER);
    expect(payload.aud).to.equal(env.JWT_AUDIENCE);
    expect(payload.exp).to.be.a('number');
    expect(payload.iat).to.be.a('number');
    expect((payload.exp as number) - (payload.iat as number)).to.equal(
      env.ACCESS_TOKEN_TTL_SECONDS,
    );
  });

  it('stores only a hashed refresh token associated with the authenticated user', async () => {
    const user = await createTestUser();

    const response = await loginRequest(user.email, user.password).expect(200);
    const refreshToken = getCookieValue(getSetCookie(response), refreshCookie.name);

    const sessions = await prisma.refreshTokenSession.findMany({
      where: { userId: user.id },
    });

    expect(sessions).to.have.length(1);

    const session = sessions[0];

    if (session === undefined) {
      throw new Error('Expected a refresh-token session to be stored.');
    }

    expect(session.userId).to.equal(user.id);
    expect(session.tokenHash).to.equal(hashRefreshToken(refreshToken));
    expect(session.tokenHash).to.not.equal(refreshToken);
    expect(session.revokedAt).to.equal(null);
    expect(session.expiresAt.getTime()).to.be.closeTo(
      Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
      5_000,
    );
  });

  it('rejects an incorrect password without issuing tokens', async () => {
    const user = await createTestUser();

    const response = await loginRequest(user.email, 'WrongPassword123!').expect(401);

    expect(response.body).to.deep.equal(invalidCredentialsBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
    expect(await prisma.refreshTokenSession.count({ where: { userId: user.id } })).to.equal(0);
  });

  it('rejects an unknown email with the same generic response', async () => {
    const email = nextEmail();

    const response = await loginRequest(email, validPassword).expect(401);

    expect(response.body).to.deep.equal(invalidCredentialsBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('rejects an invalid email format', async () => {
    const response = await loginRequest('not-an-email', validPassword).expect(400);

    expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    expect(response.body.error.details).to.deep.include({
      field: 'email',
      message: 'Enter a valid email address.',
    });
  });

  it('rejects missing credentials', async () => {
    const response = await request(loginApp).post('/api/v1/auth/login').send({}).expect(400);

    expect(response.body.error.code).to.equal('VALIDATION_ERROR');

    const fields = (response.body.error.details as Array<{ field: string }>).map(
      (detail) => detail.field,
    );

    expect(fields).to.have.members(['email', 'password']);
  });

  it('rejects unexpected request fields', async () => {
    const response = await request(loginApp)
      .post('/api/v1/auth/login')
      .send({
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

  it('does not expose database failures', async () => {
    const failingRepository: UserRepository = {
      emailExists: async () => false,
      create: async () => {
        throw new Error('Not used by this test.');
      },
      findForLogin: async () => {
        throw new Error('secret database details');
      },
      findById: async () => null,
      updateName: async () => null,
    };
    const unusedSessions: RefreshTokenSessionRepository = {
      create: async () => {},
      rotate: async () => ({ status: 'invalid' }),
      revokeFamilyByTokenHash: async () => {},
    };
    const failingApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: createAuthService(failingRepository, unusedSessions),
        }),
      }),
    });

    const response = await request(failingApp)
      .post('/api/v1/auth/login')
      .send({ email: nextEmail(), password: validPassword })
      .expect(500);

    expect(response.body).to.deep.equal({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        details: [],
      },
    });
    expect(response.text).to.not.include('secret database details');
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('does not issue a cookie when refresh-session storage fails', async () => {
    const user = await createTestUser();
    const failingSessions: RefreshTokenSessionRepository = {
      create: async () => {
        throw new Error('secret session storage details');
      },
      rotate: async () => ({ status: 'invalid' }),
      revokeFamilyByTokenHash: async () => {},
    };
    const failingApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: createAuthService(userRepository, failingSessions),
        }),
      }),
    });

    const response = await request(failingApp)
      .post('/api/v1/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(500);

    expect(response.body.error.code).to.equal('INTERNAL_SERVER_ERROR');
    expect(response.text).to.not.include('secret session storage details');
    expect(response.headers['set-cookie']).to.equal(undefined);
    expect(await prisma.refreshTokenSession.count({ where: { userId: user.id } })).to.equal(0);
  });

  it('rate limits repeated login attempts', async () => {
    const stubService: AuthService = {
      register: async () => {
        throw new Error('Not used by this test.');
      },
      login: async (input) => ({
        user: {
          id: '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11',
          name: 'Ada Lovelace',
          email: input.email,
        },
        accessToken: 'stub-access-token',
        refreshToken: 'stub-refresh-token',
        refreshTokenExpiresAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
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
          loginRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 2 }),
        }),
      }),
    });
    const credentials = {
      email: nextEmail(),
      password: validPassword,
    };

    await request(limitedApp).post('/api/v1/auth/login').send(credentials).expect(200);
    await request(limitedApp).post('/api/v1/auth/login').send(credentials).expect(200);

    const response = await request(limitedApp)
      .post('/api/v1/auth/login')
      .send(credentials)
      .expect(429);

    expect(response.body.error).to.deep.equal({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
      details: [],
    });
  });
});
