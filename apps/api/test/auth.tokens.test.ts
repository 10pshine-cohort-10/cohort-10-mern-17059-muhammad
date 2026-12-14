import { expect } from 'chai';
import { SignJWT, jwtVerify } from 'jose';
import { describe, it } from 'mocha';
import {
  getRefreshCookieClearOptions,
  getRefreshCookieOptions,
  getRefreshTokenExpiresAt,
  refreshCookie,
} from '../src/config/auth.js';
import { env, loadEnv } from '../src/config/env.js';
import {
  createAccessToken,
  generateRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from '../src/utils/tokens.js';

const baseEnv: NodeJS.ProcessEnv = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/notes_app_test',
  FRONTEND_ORIGIN: 'http://localhost:5173',
  JWT_SECRET: 'a'.repeat(48),
  JWT_ISSUER: 'notes-app-api',
  JWT_AUDIENCE: 'notes-app-web',
  ACCESS_TOKEN_TTL_SECONDS: '120',
  REFRESH_TOKEN_TTL_DAYS: '3',
};

describe('Authentication token utilities', () => {
  it('signs access tokens with the configured issuer, audience, subject, and lifetime', async () => {
    const userId = '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11';
    const token = await createAccessToken(userId);
    const secret = new TextEncoder().encode(env.JWT_SECRET);
    const { payload, protectedHeader } = await jwtVerify(token, secret, {
      algorithms: ['HS256'],
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
    });

    expect(protectedHeader).to.include({ alg: 'HS256', typ: 'JWT' });
    expect(payload).to.have.all.keys('sub', 'jti', 'iss', 'aud', 'iat', 'exp');
    expect(payload.sub).to.equal(userId);
    expect(payload.iss).to.equal(env.JWT_ISSUER);
    expect(payload.aud).to.equal(env.JWT_AUDIENCE);
    expect(payload.exp).to.be.a('number');
    expect(payload.iat).to.be.a('number');
    expect((payload.exp as number) - (payload.iat as number)).to.equal(
      env.ACCESS_TOKEN_TTL_SECONDS,
    );
  });

  it('verifies access tokens and returns the authenticated user ID', async () => {
    const userId = '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11';
    const token = await createAccessToken(userId);

    expect(await verifyAccessToken(token)).to.deep.equal({ userId });
  });

  it('rejects a token signed with a different secret', async () => {
    const userId = '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11';
    const now = Math.floor(Date.now() / 1000);
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(userId)
      .setIssuer(env.JWT_ISSUER)
      .setAudience(env.JWT_AUDIENCE)
      .setIssuedAt(now)
      .setExpirationTime(now + 60)
      .sign(new TextEncoder().encode('b'.repeat(48)));

    let caught: unknown;

    try {
      await verifyAccessToken(token);
    } catch (error) {
      caught = error;
    }

    expect(caught).to.be.instanceOf(Error);
  });

  it('generates unique refresh tokens and hashes them deterministically', () => {
    const first = generateRefreshToken();
    const second = generateRefreshToken();
    const tokenHash = hashRefreshToken(first);

    expect(first).to.not.equal(second);
    expect(first.length).to.be.greaterThanOrEqual(64);
    expect(tokenHash).to.match(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenHash).to.not.equal(first);
    expect(hashRefreshToken(first)).to.equal(tokenHash);
  });

  it('uses secure HttpOnly cookies in production and HTTP-compatible cookies locally', () => {
    const production = getRefreshCookieOptions('production');
    const development = getRefreshCookieOptions('development');
    const productionClear = getRefreshCookieClearOptions('production');
    const developmentClear = getRefreshCookieClearOptions('development');

    expect(production).to.include({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: refreshCookie.path,
      maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    });
    expect(development).to.include({
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: refreshCookie.path,
    });
    expect(productionClear).to.include({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: refreshCookie.path,
    });
    expect(developmentClear).to.include({
      httpOnly: true,
      secure: false,
      sameSite: 'lax',
      path: refreshCookie.path,
    });
    expect(productionClear).to.not.have.property('maxAge');
  });

  it('computes refresh-token expiration from the configured lifetime', () => {
    const now = Date.UTC(2026, 0, 1);

    expect(getRefreshTokenExpiresAt(now).getTime()).to.equal(
      now + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );
  });
});

describe('Authentication environment validation', () => {
  it('accepts and coerces valid authentication configuration', () => {
    const parsed = loadEnv(baseEnv);

    expect(parsed.FRONTEND_ORIGIN).to.equal('http://localhost:5173');
    expect(parsed.JWT_ISSUER).to.equal('notes-app-api');
    expect(parsed.JWT_AUDIENCE).to.equal('notes-app-web');
    expect(parsed.ACCESS_TOKEN_TTL_SECONDS).to.equal(120);
    expect(parsed.REFRESH_TOKEN_TTL_DAYS).to.equal(3);
  });

  it('normalizes a trailing slash on the frontend origin', () => {
    const parsed = loadEnv({
      ...baseEnv,
      FRONTEND_ORIGIN: 'http://localhost:5173/',
    });

    expect(parsed.FRONTEND_ORIGIN).to.equal('http://localhost:5173');
  });

  it('rejects a missing frontend origin', () => {
    const withoutOrigin: NodeJS.ProcessEnv = { ...baseEnv };
    delete withoutOrigin.FRONTEND_ORIGIN;

    expect(() => loadEnv(withoutOrigin)).to.throw(/FRONTEND_ORIGIN/);
  });

  it('rejects wildcard and path-bearing frontend origins', () => {
    expect(() => loadEnv({ ...baseEnv, FRONTEND_ORIGIN: '*' })).to.throw(
      /FRONTEND_ORIGIN/,
    );
    expect(() =>
      loadEnv({ ...baseEnv, FRONTEND_ORIGIN: 'https://example.com/app' }),
    ).to.throw(/FRONTEND_ORIGIN/);
  });

  it('rejects a missing JWT secret', () => {
    const withoutSecret: NodeJS.ProcessEnv = { ...baseEnv };
    delete withoutSecret.JWT_SECRET;

    expect(() => loadEnv(withoutSecret)).to.throw(/JWT_SECRET/);
  });

  it('rejects the example JWT secret placeholder', () => {
    expect(() =>
      loadEnv({
        ...baseEnv,
        JWT_SECRET: 'replace-with-a-random-secret-at-least-32-characters',
      }),
    ).to.throw(/placeholder/);
  });

  it('rejects an access-token lifetime outside the allowed range', () => {
    expect(() =>
      loadEnv({ ...baseEnv, ACCESS_TOKEN_TTL_SECONDS: '30' }),
    ).to.throw(/ACCESS_TOKEN_TTL_SECONDS/);
  });
});
