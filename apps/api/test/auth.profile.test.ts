import { expect } from 'chai';
import { after, beforeEach, describe, it } from 'mocha';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { prisma } from '../src/config/database.js';
import { createAccessToken } from '../src/utils/tokens.js';
import { createTestUser, removeTestUsers } from './auth.test-helpers.js';

const TEST_EMAIL_PREFIX = `profile-test-${process.pid}-`;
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

describe('PATCH /api/v1/auth/me', () => {
  beforeEach(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
  });

  after(async () => {
    await removeTestUsers(TEST_EMAIL_PREFIX);
    await prisma.$disconnect();
  });

  it('updates the authenticated user name and returns only the public profile', async () => {
    const user = await createTestUser(nextEmail(), undefined, 'Grace Hopper');
    const token = await createAccessToken(user.id);
    const original = await prisma.user.findUnique({
      where: { id: user.id },
      select: { createdAt: true },
    });

    if (original === null) {
      throw new Error('Expected the test user to exist.');
    }

    const response = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '  Admiral Grace Hopper  ' })
      .expect(200);

    expect(response.body).to.have.all.keys('user');
    expect(response.body.user).to.deep.equal({
      id: user.id,
      name: 'Admiral Grace Hopper',
      email: user.email,
      createdAt: original.createdAt.toISOString(),
    });
    expect(response.body.user).to.not.have.property('passwordHash');

    const storedUser = await prisma.user.findUnique({ where: { id: user.id } });

    expect(storedUser?.name).to.equal('Admiral Grace Hopper');
    expect(storedUser?.email).to.equal(user.email);
  });

  it('does not allow changing email, id, or internal fields', async () => {
    const user = await createTestUser(nextEmail(), undefined, 'Grace Hopper');
    const token = await createAccessToken(user.id);

    for (const body of [
      { name: 'New Name', email: nextEmail() },
      { name: 'New Name', id: '00000000-0000-4000-8000-000000000000' },
      { name: 'New Name', passwordHash: 'attacker-controlled-hash' },
    ]) {
      const response = await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send(body)
        .expect(400);

      expect(response.body.error.code).to.equal('VALIDATION_ERROR');
      expect(response.body.error.details).to.deep.include({
        field: 'body',
        message: `Unrecognized key: "${Object.keys(body)[1]}"`,
      });
    }

    const storedUser = await prisma.user.findUnique({ where: { id: user.id } });

    expect(storedUser?.name).to.equal('Grace Hopper');
    expect(storedUser?.email).to.equal(user.email);
  });

  it('rejects invalid names', async () => {
    const user = await createTestUser(nextEmail(), undefined, 'Grace Hopper');
    const token = await createAccessToken(user.id);

    for (const name of ['', '   ', 'x'.repeat(101), 42, null]) {
      const response = await request(app)
        .patch('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({ name })
        .expect(400);

      expect(response.body.error.code).to.equal('VALIDATION_ERROR');
    }

    const storedUser = await prisma.user.findUnique({ where: { id: user.id } });

    expect(storedUser?.name).to.equal('Grace Hopper');
  });

  it('rejects an unauthenticated request', async () => {
    const response = await request(app)
      .patch('/api/v1/auth/me')
      .send({ name: 'Grace Hopper' })
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });

  it('rejects a valid token whose user no longer exists', async () => {
    const user = await createTestUser(nextEmail());
    const token = await createAccessToken(user.id);

    await prisma.user.delete({ where: { id: user.id } });

    const response = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Grace Hopper' })
      .expect(401);

    expect(response.body).to.deep.equal(unauthorizedBody);
  });
});
