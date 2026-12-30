import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { forbiddenOriginError } from '../utils/auth-errors.js';

const allowedMethods = 'GET,POST,PUT,PATCH,DELETE,OPTIONS';
const allowedHeaders = 'Authorization,Content-Type';

export const corsMiddleware: RequestHandler = (request, response, next) => {
  const origin = request.get('origin');

  response.vary('Origin');

  if (origin === env.FRONTEND_ORIGIN) {
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Credentials', 'true');
    response.setHeader(
      'Access-Control-Expose-Headers',
      'RateLimit,RateLimit-Policy,Retry-After',
    );
  }

  if (request.method === 'OPTIONS') {
    if (origin !== env.FRONTEND_ORIGIN) {
      next(forbiddenOriginError());
      return;
    }

    response.setHeader('Access-Control-Allow-Methods', allowedMethods);
    response.setHeader('Access-Control-Allow-Headers', allowedHeaders);
    response.setHeader('Access-Control-Max-Age', '600');
    response.status(204).end();
    return;
  }

  next();
};
