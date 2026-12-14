import { Router, type RequestHandler } from 'express';
import { loginRateLimit, registrationRateLimit } from '../config/auth.js';
import {
  createLoginController,
  createRegisterController,
} from '../controllers/auth.controller.js';
import { createRateLimiter } from '../middleware/rate-limit.js';
import { authService, type AuthService } from '../services/auth.service.js';

export interface AuthRouterOptions {
  authService?: AuthService;
  registerRateLimiter?: RequestHandler;
  loginRateLimiter?: RequestHandler;
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const service = options.authService ?? authService;
  const registerRateLimiter =
    options.registerRateLimiter ?? createRateLimiter(registrationRateLimit);
  const loginRateLimiter = options.loginRateLimiter ?? createRateLimiter(loginRateLimit);

  router.post('/register', registerRateLimiter, createRegisterController(service));
  router.post('/login', loginRateLimiter, createLoginController(service));

  return router;
}

export const authRouter = createAuthRouter();
