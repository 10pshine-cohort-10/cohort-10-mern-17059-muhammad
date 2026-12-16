import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';

export interface ApiRouterOptions {
  authRouter?: Router;
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/v1/auth', options.authRouter ?? authRouter);

  return router;
}

export const apiRouter = createApiRouter();
