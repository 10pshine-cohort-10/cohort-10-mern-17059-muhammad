import { createHash, randomBytes } from 'node:crypto';
import { SignJWT } from 'jose';
import { env } from '../config/env.js';

const jwtSecret = new TextEncoder().encode(env.JWT_SECRET);
const jwtAlgorithm = 'HS256';
const refreshTokenBytes = 48;

export async function createAccessToken(userId: string): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000);

  return new SignJWT({})
    .setProtectedHeader({ alg: jwtAlgorithm, typ: 'JWT' })
    .setSubject(userId)
    .setIssuer(env.JWT_ISSUER)
    .setAudience(env.JWT_AUDIENCE)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + env.ACCESS_TOKEN_TTL_SECONDS)
    .sign(jwtSecret);
}

export function generateRefreshToken(): string {
  return randomBytes(refreshTokenBytes).toString('base64url');
}

// The refresh token contains 384 bits of randomness, so a fast SHA-256 hash is
// sufficient and avoids imposing a slow password hash on every refresh request.
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
