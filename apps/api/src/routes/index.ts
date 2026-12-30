import { Router } from 'express';
import { authRouter } from './auth.routes.js';
import { healthRouter } from './health.routes.js';
import { noteRouter } from './note.routes.js';
import { tagRouter } from './tag.routes.js';

export interface ApiRouterOptions {
  authRouter?: Router;
  noteRouter?: Router;
  tagRouter?: Router;
}

export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/v1/auth', options.authRouter ?? authRouter);
  router.use('/v1/notes', options.noteRouter ?? noteRouter);
  router.use('/v1/tags', options.tagRouter ?? tagRouter);

  return router;
}

export const apiRouter = createApiRouter();
