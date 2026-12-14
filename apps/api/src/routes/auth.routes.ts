import { Router, type RequestHandler } from 'express';
import { registrationRateLimit } from '../config/auth.js';
import { createRegisterController } from '../controllers/auth.controller.js';
import { createRateLimiter } from '../middleware/rate-limit.js';
import { authService, type AuthService } from '../services/auth.service.js';

export interface AuthRouterOptions {
  authService?: AuthService;
  registerRateLimiter?: RequestHandler;
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const service = options.authService ?? authService;
  const registerRateLimiter =
    options.registerRateLimiter ?? createRateLimiter(registrationRateLimit);

  router.post('/register', registerRateLimiter, createRegisterController(service));

  return router;
}

export const authRouter = createAuthRouter();
