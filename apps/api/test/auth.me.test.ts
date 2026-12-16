import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `me-test-${process.pid}-`;
const unauthorizedBody = {
  error: {
    code: 'UNAUTHORIZED',
    message: 'Authentication is required.',
    details: [],
  },
};
const app = createApp();
let emailCounter = 0;

function nextEmail(): string {
  emailCounter += 1;
  return `${TEST_EMAIL_PREFIX}${Date.now()}-${emailCounter}@example.com`;
}

describe('GET /api/v1/auth/me', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('returns only the authenticated user public profile', async () => {
    const user = await createTestUser(nextEmail(), undefined, 'Grace Hopper');
    const token = await createAccessToken(user.id);
    const storedUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { createdAt: true, passwordHash: true },
    });

    if (storedUser === null) {
      throw new Error('Expected the test user to exist.');
    }

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(response.body).to.have.all.keys('user');
    expect(response.body.user).to.deep.equal({
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: storedUser.createdAt.toISOString(),
    });
    expect(response.body.user).to.not.have.property('passwordHash');
    expect(response.body.user).to.not.have.property('refreshTokenSessions');
    expect(response.text).to.not.include(storedUser.passwordHash);

    const serialized = JSON.stringify(response.body);
    expect(serialized).to.not.include('tokenHash');
    expect(serialized).to.not.include('revokedAt');
  });

  it('rejects an unauthenticated request', async () => {
    const response = await request(app).get('/api/v1/auth/me').expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects an invalid access token', async () => {
    const token = await createAccessToken(randomUUID());

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}not-valid`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const user = await createTestUser(nextEmail());
    const token = await createAccessToken(user.id);

    await prisma.user.delete({ where: { id: user.id } });

    const response = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });
});
