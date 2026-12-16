import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { refreshCookie } from '../src/config/auth.js';
import { prisma } from '../src/config/database.js';
import { createRateLimiter } from '../src/middleware/rate-limit.js';
import type { RefreshTokenSessionRepository } from '../src/repositories/refresh-token-session.repository.js';
import { userRepository } from '../src/repositories/user.repository.js';
import { createAuthRouter } from '../src/routes/auth.routes.js';
import { createApiRouter } from '../src/routes/index.js';
import { createAuthService } from '../src/services/auth.service.js';
import {
  createTestUser,
  getCookieValue,
  getSetCookie,
  loginAndGetRefreshToken,
  logoutRequest,
  refreshCookieHeader,
  refreshRequest,
  removeTestUsers,
  testOrigin,
} from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `logout-test-${process.pid}-`;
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

function expectClearedCookie(setCookie: string): void {
  expect(setCookie).to.match(new RegExp(`^${refreshCookie.name}=;`));
  expect(setCookie.toLowerCase()).to.include('path=/api/v1/auth');
  expect(setCookie.toLowerCase()).to.include('httponly');
  expect(setCookie.toLowerCase()).to.include('samesite=lax');
  expect(setCookie.toLowerCase()).to.include('expires=thu, 01 jan 1970 00:00:00 gmt');
}

describe('POST /api/v1/auth/logout', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('revokes the active token family and clears the refresh cookie', async () => {
    const user = await createTestUser(nextEmail());
    const firstToken = await loginAndGetRefreshToken(app, user.email, user.password);
    const rotation = await refreshRequest(app, firstToken).expect(200);
    const activeToken = getCookieValue(getSetCookie(rotation), refreshCookie.name);

    const response = await logoutRequest(app, activeToken).expect(204);

    expect(response.text).to.equal('');
    expect(response.headers['cache-control']).to.equal('no-store');
    expectClearedCookie(getSetCookie(response));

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

    await refreshRequest(app, activeToken).expect(401);
  });

  it('clears the cookie safely when it is missing', async () => {
    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', testOrigin)
      .expect(204);

    expectClearedCookie(getSetCookie(response));
  });

  it('is safe to call repeatedly', async () => {
    const user = await createTestUser(nextEmail());
    const refreshToken = await loginAndGetRefreshToken(app, user.email, user.password);

    await logoutRequest(app, refreshToken).expect(204);
    await logoutRequest(app, refreshToken).expect(204);
    await logoutRequest(app, refreshToken).expect(204);
  });

  it('returns success for an unknown refresh token without revealing session information', async () => {
    const response = await logoutRequest(app, 'unknown-refresh-token').expect(204);

    expectClearedCookie(getSetCookie(response));
  });

  it('rejects an unexpected origin and keeps the session active', async () => {
    const user = await createTestUser(nextEmail());
    const refreshToken = await loginAndGetRefreshToken(app, user.email, user.password);

    const response = await request(app)
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://attacker.example')
      .set('Cookie', refreshCookieHeader(refreshToken))
      .expect(403);

    expect(response.body).to.deep.equal(forbiddenBody);
    expect(response.headers['set-cookie']).to.equal(undefined);

    const session = await prisma.refreshTokenSession.findFirst({
      where: { userId: user.id },
    });

    expect(session?.revokedAt).to.equal(null);
    await refreshRequest(app, refreshToken).expect(200);
  });

  it('does not expose logout database failures', async () => {
    const failingSessions: RefreshTokenSessionRepository = {
      create: async () => {},
      rotate: async () => ({ status: 'invalid' }),
      revokeFamilyByTokenHash: async () => {
        throw new Error('secret logout database details');
      },
    };
    const failingApp = createApp({
      apiRouter: createApiRouter({
        authRouter: createAuthRouter({
          authService: createAuthService(userRepository, failingSessions),
        }),
      }),
    });

    const response = await logoutRequest(failingApp, 'some-refresh-token').expect(500);

    expect(response.body).to.deep.equal({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
        details: [],
      },
    });
    expect(response.text).to.not.include('secret logout database details');
    expectClearedCookie(getSetCookie(response));
  });
});
