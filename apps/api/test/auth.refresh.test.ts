import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import { jwtVerify } from 'jose';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { refreshCookie } from '../src/config/auth.js';
import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';
import type { RefreshTokenSessionRepository } from '../src/repositories/refresh-token-session.repository.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createApiRouter } from '../src/routes/index.js';
import { createAuthService, type AuthService } from '../src/services/auth.service.js';
import { hashRefreshToken } from '../src/utils/tokens.js';
import {
  createTestUser,
  getCookieValue,
  getSetCookie,
  loginAndGetRefreshToken,
  refreshCookieHeader,
  refreshRequest,
  removeTestUsers,
  testOrigin,
} from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `refresh-test-${process.pid}-`;
const unauthorizedBody = {
  error: {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    details: [],
  },
};
const forbiddenBody = {
  error: {
    code: 'FORBIDDEN',
    message: 'This request is not allowed.',
    details: [],
  },
};
let emailCounter = 0;

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

function createTestApp(): ReturnType<typeof createApp> {
  return createApp({
    apiRouter: createApiRouter({
      authRouter: createAuthRouter({
        loginRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 1_000 }),
        registerRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 1_000 }),
        refreshRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 1_000 }),
      }),
    }),
  });
}

const app = createTestApp();

describe('POST /api/v1/auth/refresh', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('rotates the refresh token, revokes the old one, and issues a new access token', async () => {
    const user = await createTestUser(nextEmail());
    const firstToken = await loginAndGetRefreshToken(app, user.email, user.password);

    const response = await refreshRequest(app, firstToken).expect(200);

    expect(response.body).to.have.all.keys('accessToken');
    expect(response.body.accessToken).to.be.a('string').and.not.empty;
    expect(response.headers['cache-control']).to.equal('no-store');

    const secondToken = getCookieValue(getSetCookie(response), refreshCookie.name);

    expect(secondToken).to.be.a('string').and.not.empty;
    expect(secondToken).to.not.equal(firstToken);
    expect(response.text).to.not.include(secondToken);

    const setCookie = getSetCookie(response);
    expect(setCookie.toLowerCase()).to.include('httponly');
    expect(setCookie.toLowerCase()).to.include('samesite=lax');
    expect(setCookie.toLowerCase()).to.include('path=/api/v1/auth');
    expect(setCookie.toLowerCase()).to.include(
      `max-age=${env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60}`,
    );

    const { payload } = await jwtVerify(
      response.body.accessToken as string,
      new TextEncoder().encode(env.JWT_SECRET),
      {
        algorithms: ['HS256'],
        issuer: env.JWT_ISSUER,
        audience: env.JWT_AUDIENCE,
      },
    );

    expect(payload.sub).to.equal(user.id);

    const sessions = await prisma.refreshTokenSession.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'asc' },
    });

    expect(sessions).to.have.length(2);

    const oldSession = sessions[0];
    const newSession = sessions[1];

    if (oldSession === undefined || newSession === undefined) {
      throw new Error('Expected two refresh-token sessions.');
    }

    expect(oldSession.tokenHash).to.equal(hashRefreshToken(firstToken));
    expect(oldSession.revokedAt).to.be.instanceOf(Date);
    expect(newSession.tokenHash).to.equal(hashRefreshToken(secondToken));
    expect(newSession.revokedAt).to.equal(null);
    expect(newSession.familyId).to.equal(oldSession.familyId);
    expect(newSession.userId).to.equal(user.id);
    expect(newSession.expiresAt.getTime()).to.be.closeTo(
      Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
      5_000,
    );
    expect(
      await prisma.refreshTokenSession.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ).to.equal(1);
  });

  it('rejects a missing refresh cookie', async () => {
    const response = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', testOrigin)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('rejects an unknown refresh token', async () => {
    const response = await refreshRequest(app, 'unknown-refresh-token').expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('rejects an expired refresh token', async () => {
    const user = await createTestUser(nextEmail());
    const expiredToken = 'expired-refresh-token';

    await prisma.refreshTokenSession.create({
      data: {
        userId: user.id,
        familyId: randomUUID(),
        tokenHash: hashRefreshToken(expiredToken),
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    const response = await refreshRequest(app, expiredToken).expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('rejects a revoked refresh token', async () => {
    const user = await createTestUser(nextEmail());
    const firstToken = await loginAndGetRefreshToken(app, user.email, user.password);

    await refreshRequest(app, firstToken).expect(200);

    const response = await refreshRequest(app, firstToken).expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('revokes the whole token family when a rotated token is reused', async () => {
    const user = await createTestUser(nextEmail());
    const firstToken = await loginAndGetRefreshToken(app, user.email, user.password);

    const rotation = await refreshRequest(app, firstToken).expect(200);
    const secondToken = getCookieValue(getSetCookie(rotation), refreshCookie.name);

    await refreshRequest(app, firstToken).expect(401);

    const sessions = await prisma.refreshTokenSession.findMany({
      where: { userId: user.id },
    });

    expect(sessions).to.have.length(2);
    expect(sessions.every((session) => session.revokedAt !== null)).to.equal(true);
    expect(
      await prisma.refreshTokenSession.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ).to.equal(0);

    await refreshRequest(app, secondToken).expect(401);
  });

  it('allows only one of two concurrent refreshes to rotate the token', async () => {
    const user = await createTestUser(nextEmail());
    const refreshToken = await loginAndGetRefreshToken(app, user.email, user.password);

    const responses = await Promise.all([
      refreshRequest(app, refreshToken),
      refreshRequest(app, refreshToken),
    ]);

    expect(responses.map((response) => response.status).sort()).to.deep.equal([
      200, 401,
    ]);

    const successfulResponse = responses.find((response) => response.status === 200);

    if (successfulResponse === undefined) {
      throw new Error('Expected one successful refresh response.');
    }

    const replacementToken = getCookieValue(
      getSetCookie(successfulResponse),
      refreshCookie.name,
    );

    expect(
      await prisma.refreshTokenSession.count({
        where: { userId: user.id, revokedAt: null },
      }),
    ).to.equal(0);

    await refreshRequest(app, replacementToken).expect(401);
  });

  it('does not expose refresh-session database failures', async () => {
    const failingSessions: RefreshTokenSessionRepository = {
      create: async () => {},
      rotate: async () => {
        throw new Error('secret refresh database details');
      },
      revokeFamilyByTokenHash: async () => {},
    };
    const failingApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: createAuthService(userRepository, failingSessions),
        }),
      }),
    });

    const response = await refreshRequest(failingApp, 'some-refresh-token').expect(500);

    expect(response.body).to.deep.equal({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        details: [],
      },
    });
    expect(response.text).to.not.include('secret refresh database details');
    expect(response.headers['set-cookie']).to.equal(undefined);
  });

  it('rejects missing and unexpected origins without rotating the token', async () => {
    const user = await createTestUser(nextEmail());
    const refreshToken = await loginAndGetRefreshToken(app, user.email, user.password);

    const missingOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', refreshCookieHeader(refreshToken))
      .expect(403);

    expect(missingOrigin.body).to.deep.equal(forbiddenBody);

    const unexpectedOrigin = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', refreshCookieHeader(refreshToken))
      .expect(403);

    expect(unexpectedOrigin.body).to.deep.equal(forbiddenBody);
    expect(unexpectedOrigin.headers['set-cookie']).to.equal(undefined);

    const session = await prisma.refreshTokenSession.findFirst({
      where: { userId: user.id },
    });

    expect(session?.revokedAt).to.equal(null);
  });

  it('rate limits refresh requests', async () => {
    const stubService: AuthService = {
      register: async () => {
        throw new Error('Not used by this test.');
      },
      login: async () => {
        throw new Error('Not used by this test.');
      },
      refresh: async () => ({
        accessToken: 'stub-access-token',
        refreshToken: 'stub-refresh-token',
        refreshTokenExpiresAt: new Date('2026-01-01T00:00:00.000Z'),
      }),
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
          refreshRateLimiter: createRateLimiter({ windowMs: 60_000, limit: 2 }),
        }),
      }),
    });

    await refreshRequest(limitedApp, 'first-token').expect(200);
    await refreshRequest(limitedApp, 'second-token').expect(200);

    const response = await refreshRequest(limitedApp, 'third-token').expect(429);

    expect(response.body.error).to.deep.equal({
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please try again later.',
      details: [],
    });
  });
});
