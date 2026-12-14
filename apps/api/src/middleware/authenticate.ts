import type { Request, RequestHandler } from 'express';
import type { AuthContext } from '../types/auth.js';
import { AppError } from '../utils/app-error.js';
import { unauthenticatedError } from '../utils/auth-errors.js';
import { verifyAccessToken } from '../utils/tokens.js';

const bearerTokenPattern = /^Bearer ([^\s]+)$/i;

export const authenticate: RequestHandler = async (request, _response, next) => {
  try {
    const authorization = request.get('authorization');
    const match = authorization === undefined
      ? null
      : bearerTokenPattern.exec(authorization.trim());
    const token = match?.[1];

    if (token === undefined) {
      throw unauthenticatedError();
    }

    const { userId } = await verifyAccessToken(token);

    request.auth = { userId };
    next();
  } catch (error) {
    next(error instanceof AppError ? error : unauthenticatedError());
  }
};

export function requireAuthContext(request: Request): AuthContext {
  if (request.auth === undefined) {
    throw unauthenticatedError();
  }

  return request.auth;
}
