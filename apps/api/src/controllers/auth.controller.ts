import type { Request, RequestHandler } from 'express';
import {
  getRefreshCookieClearOptions,
  getRefreshCookieOptions,
  refreshCookie,
} from '../config/auth.js';
import { requireAuthContext } from '../middleware/authenticate.js';
import type { AuthService } from '../services/auth.service.js';
import type {
  CurrentUserResponse,
  LoginResponse,
  RefreshResponse,
  RegisterResponse,
} from '../types/api.js';
import { readCookie } from '../utils/cookies.js';
import {
  parseLoginInput,
  parseRegisterInput,
  parseUpdateProfileInput,
} from '../validators/auth.validator.js';

function getRefreshToken(request: Request): string | undefined {
  return readCookie(request.headers.cookie, refreshCookie.name);
}

export function createRegisterController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const input = parseRegisterInput(request.body as unknown);
    const user = await service.register(input);
    const body: RegisterResponse = { user };

    response.status(201).json(body);
  };
}

export function createLoginController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const input = parseLoginInput(request.body as unknown);
    const result = await service.login(input);

    response.setHeader('Cache-Control', 'no-store');
    response.cookie(refreshCookie.name, result.refreshToken, getRefreshCookieOptions());

    const body: LoginResponse = {
      user: result.user,
      accessToken: result.accessToken,
    };

    response.status(200).json(body);
  };
}

export function createRefreshController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const result = await service.refresh(getRefreshToken(request));

    response.setHeader('Cache-Control', 'no-store');
    response.cookie(refreshCookie.name, result.refreshToken, getRefreshCookieOptions());

    const body: RefreshResponse = { accessToken: result.accessToken };

    response.status(200).json(body);
  };
}

export function createLogoutController(service: AuthService): RequestHandler {
  return async (request, response) => {
    try {
      await service.logout(getRefreshToken(request));
    } finally {
      // Clear the browser cookie even if database revocation fails. The error
      // still propagates so the client knows the server-side session may remain.
      response.setHeader('Cache-Control', 'no-store');
      response.clearCookie(refreshCookie.name, getRefreshCookieClearOptions());
    }

    response.status(204).end();
  };
}

export function createCurrentUserController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const user = await service.getCurrentUser(userId);
    const body: CurrentUserResponse = { user };

    response.setHeader('Cache-Control', 'no-store');
    response.status(200).json(body);
  };
}

export function createUpdateCurrentUserController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const input = parseUpdateProfileInput(request.body as unknown);
    const user = await service.updateCurrentUser(userId, input);
    const body: CurrentUserResponse = { user };

    response.setHeader('Cache-Control', 'no-store');
    response.status(200).json(body);
  };
}
