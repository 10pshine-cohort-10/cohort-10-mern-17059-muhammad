import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { refreshCookie } from '../src/config/auth.js';
import { prisma } from '../src/config/database.js';
import { env } from '../src/config/env.js';
import { hashPassword } from '../src/utils/password.js';

export const testOrigin = env.FRONTEND_ORIGIN;
export const testPassword = 'CorrectHorseBattery1!';

export interface TestUser {
  id: string;
  name: string;
  email: string;
  password: string;
}

export async function createTestUser(
  email: string,
  password: string = testPassword,
  name = 'Ada Lovelace',
): Promise<TestUser> {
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

export async function removeTestUsers(prefix: string): Promise<void> {
  await prisma.user.deleteMany({
    where: { email: { startsWith: prefix } },
  });
}

export function getSetCookie(response: Response): string {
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

export function getCookieValue(setCookie: string, name: string): string {
  const pair = setCookie.split(';', 1)[0];
  const prefix = `${name}=`;

  if (pair === undefined || !pair.startsWith(prefix)) {
    throw new Error(`Expected a ${name} cookie.`);
  }

  return decodeURIComponent(pair.slice(prefix.length));
}

export function refreshCookieHeader(token: string): string {
  return `${refreshCookie.name}=${encodeURIComponent(token)}`;
}

export function loginRequest(app: Express, email: string, password: string) {
  return request(app)
    .post('/api/v1/auth/login')
    .set('Origin', testOrigin)
    .send({ email, password });
}

export function refreshRequest(app: Express, refreshToken?: string) {
  const pending = request(app)
    .post('/api/v1/auth/refresh')
    .set('Origin', testOrigin);

  return refreshToken === undefined
    ? pending
    : pending.set('Cookie', refreshCookieHeader(refreshToken));
}

export function logoutRequest(app: Express, refreshToken?: string) {
  const pending = request(app)
    .post('/api/v1/auth/logout')
    .set('Origin', testOrigin);

  return refreshToken === undefined
    ? pending
    : pending.set('Cookie', refreshCookieHeader(refreshToken));
}

export async function loginAndGetRefreshToken(
  app: Express,
  email: string,
  password: string,
): Promise<string> {
  const response = await loginRequest(app, email, password).expect(200);

  return getCookieValue(getSetCookie(response), refreshCookie.name);
}
