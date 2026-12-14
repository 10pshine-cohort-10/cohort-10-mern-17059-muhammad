import { expect } from 'chai';
import { jwtVerify } from 'jose';
import { describe, it } from 'mocha';
import {
  getRefreshCookieOptions,
  getRefreshTokenExpiresAt,
  refreshCookie,
} from '../src/config/auth.js';
import { env, loadEnv } from '../src/config/env.js';
import {
  createAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from '../src/utils/tokens.js';

const baseEnv: NodeJS.ProcessEnv = {
  DATABASE_URL: 'postgresql://user:password@localhost:5432/notes_app_test',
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
    expect(payload).to.have.all.keys('sub', 'iss', 'aud', 'iat', 'exp');
    expect(payload.sub).to.equal(userId);
    expect(payload.iss).to.equal(env.JWT_ISSUER);
    expect(payload.aud).to.equal(env.JWT_AUDIENCE);
    expect(payload.exp).to.be.a('number');
    expect(payload.iat).to.be.a('number');
    expect((payload.exp as number) - (payload.iat as number)).to.equal(
      env.ACCESS_TOKEN_TTL_SECONDS,
    );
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

    expect(parsed.JWT_ISSUER).to.equal('notes-app-api');
    expect(parsed.JWT_AUDIENCE).to.equal('notes-app-web');
    expect(parsed.ACCESS_TOKEN_TTL_SECONDS).to.equal(120);
    expect(parsed.REFRESH_TOKEN_TTL_DAYS).to.equal(3);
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
