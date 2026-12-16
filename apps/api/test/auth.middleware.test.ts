import { expect } from 'chai';
import { SignJWT } from 'jose';
import { describe, it } from 'mocha';
import { Router } from 'express';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { authenticate, requireAuthContext } from '../src/middleware/authenticate.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { testOrigin } from './auth.test-helpers.js';

const userId = '9f1c5f1e-6f95-4d9e-9f8f-8f4e5c2b7a11';
const jwtSecret = new TextEncoder().encode(env.JWT_SECRET);
const wrongSecret = new TextEncoder().encode('b'.repeat(48));
const unauthorizedBody = {
  error: {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    details: [],
  },
};

const protectedRouter = Router();

protectedRouter.get('/protected', authenticate, (request, response) => {
  response.status(200).json({ userId: requireAuthContext(request).userId });
});

const app = createApp({ apiRouter: protectedRouter });

interface TokenOverrides {
  secret?: Uint8Array;
  algorithm?: string;
  issuer?: string;
  audience?: string;
  lifetimeSeconds?: number;
}

async function signToken(overrides: TokenOverrides = {}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({
      alg: overrides.algorithm ?? 'HS256',
      typ: 'JWT',
    })
    .setSubject(userId)
    .setIssuer(overrides.issuer ?? env.JWT_ISSUER)
    .setAudience(overrides.audience ?? env.JWT_AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(now + (overrides.lifetimeSeconds ?? 60))
    .sign(overrides.secret ?? jwtSecret);
}

describe('Authentication middleware', () => {
  it('accepts a valid access token and attaches the user ID', async () => {
    const token = await createAccessToken(userId);

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).to.deep.equal({ userId });
  });

  it('rejects a missing authorization header', async () => {
    const response = await request(app).get('/api/protected').expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects malformed authorization headers', async () => {
    const headers = [
      'Bearer',
      'Bearer ',
      'Basic abc',
      'Token abc',
      'Bearer token extra',
      'Bearer  two-spaces',
    ];

    for (const authorization of headers) {
      const response = await request(app)
        .get('/api/protected')
        .set('Authorization', authorization)
        .expect(401);

      expect(response.body).to.deep.equal(unauthorizedBody);
    }
  });

  it('rejects a token with an invalid signature', async () => {
    const token = await signToken({ secret: wrongSecret });

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects an expired token', async () => {
    const token = await signToken({ lifetimeSeconds: -60 });

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects a token with the wrong issuer', async () => {
    const token = await signToken({ issuer: 'other-api' });

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects a token with the wrong audience', async () => {
    const token = await signToken({ audience: 'other-client' });

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects an unsupported signing algorithm', async () => {
    const token = await signToken({ algorithm: 'HS512' });

    const response = await request(app)
      .get('/api/protected')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('allows only the configured frontend origin in CORS preflights', async () => {
    const trusted = await request(app)
      .options('/api/protected')
      .set('Origin', testOrigin)
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'authorization')
      .expect(204);

    expect(trusted.headers['access-control-allow-origin']).to.equal(testOrigin);
    expect(trusted.headers['access-control-allow-credentials']).to.equal('true');
    expect(trusted.headers['access-control-allow-methods']).to.include('GET');

    const untrusted = await request(app)
      .options('/api/protected')
      .set('Origin', 'https://attacker.example')
      .set('Access-Control-Request-Method', 'GET')
      .expect(403);

    expect(untrusted.body).to.deep.equal({
      error: {
        code: 'FORBIDDEN',
        message: 'This request is not allowed.',
        details: [],
      },
    });
  });
});
