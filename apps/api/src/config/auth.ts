import type { CookieOptions } from 'express';
import { env, type Env } from './env.js';

export const accountRules = Object.freeze({
  nameMaxLength: 100,
  emailMaxLength: 254,
  passwordMinLength: 12,
  passwordMaxLength: 128,
});

export const registrationRateLimit = Object.freeze({
  windowMs: 15 * 60 * 1000,
  limit: 10,
});

export const loginRateLimit = Object.freeze({
  windowMs: 15 * 60 * 1000,
  limit: 10,
});

export const refreshRateLimit = Object.freeze({
  windowMs: 15 * 60 * 1000,
  limit: 60,
});

export const refreshCookie = Object.freeze({
  name: 'refresh_token',
  path: '/api/v1/auth',
  sameSite: 'lax' as const,
});

const millisecondsPerDay = 24 * 60 * 60 * 1000;

export function getRefreshTokenExpiresAt(now = Date.now()): Date {
  return new Date(now + env.REFRESH_TOKEN_TTL_DAYS * millisecondsPerDay);
}

export function getRefreshCookieOptions(
  nodeEnv: Env['NODE_ENV'] = env.NODE_ENV,
): CookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: refreshCookie.sameSite,
    path: refreshCookie.path,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * millisecondsPerDay,
  };
}

export function getRefreshCookieClearOptions(
  nodeEnv: Env['NODE_ENV'] = env.NODE_ENV,
): CookieOptions {
  return {
    httpOnly: true,
    secure: nodeEnv === 'production',
    sameSite: refreshCookie.sameSite,
    path: refreshCookie.path,
  };
}
