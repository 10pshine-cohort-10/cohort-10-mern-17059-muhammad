import type { RequestHandler } from 'express';
import { getRefreshCookieOptions, refreshCookie } from '../config/auth.js';
import type { AuthService } from '../services/auth.service.js';
import type { LoginResponse, RegisterResponse } from '../types/api.js';
import { parseLoginInput, parseRegisterInput } from '../validators/auth.validator.js';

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
