import { Router, type RequestHandler } from 'express';
import { loginRateLimit, refreshRateLimit, registrationRateLimit } from '../config/auth.js';
import {
  createCurrentUserController,
  createLoginController,
  createLogoutController,
  createRefreshController,
  createRegisterController,
  createUpdateCurrentUserController,
} from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { createRateLimiter } from '../middleware/rate-limit.js';
import { requireTrustedOrigin } from '../middleware/require-trusted-origin.js';
import { authService, type AuthService } from '../services/auth.service.js';

export interface AuthRouterOptions {
  authService?: AuthService;
  registerRateLimiter?: RequestHandler;
  loginRateLimiter?: RequestHandler;
  refreshRateLimiter?: RequestHandler;
}

export function createAuthRouter(options: AuthRouterOptions = {}): Router {
  const router = Router();
  const service = options.authService ?? authService;
  const registerRateLimiter =
    options.registerRateLimiter ?? createRateLimiter(registrationRateLimit);
  const loginRateLimiter = options.loginRateLimiter ?? createRateLimiter(loginRateLimit);
  const refreshRateLimiter =
    options.refreshRateLimiter ?? createRateLimiter(refreshRateLimit);

  router.use((_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', registerRateLimiter, createRegisterController(service));
  router.post('/login', loginRateLimiter, createLoginController(service));
  router.post(
    '/refresh',
    refreshRateLimiter,
    requireTrustedOrigin,
    createRefreshController(service),
  );
  // Logout is intentionally not rate limited so a client can always clear its
  // refresh cookie, even after repeated or failed attempts.
  router.post('/logout', requireTrustedOrigin, createLogoutController(service));
  router.get('/me', authenticate, createCurrentUserController(service));
  router.patch('/me', authenticate, createUpdateCurrentUserController(service));

  return router;
}

export const authRouter = createAuthRouter();
