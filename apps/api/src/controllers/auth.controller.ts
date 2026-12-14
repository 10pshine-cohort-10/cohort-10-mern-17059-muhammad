import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.js';
import type { RegisterResponse } from '../types/api.js';
import { parseRegisterInput } from '../validators/auth.validator.js';

export function createRegisterController(service: AuthService): RequestHandler {
  return async (request, response) => {
    const input = parseRegisterInput(request.body as unknown);
    const user = await service.register(input);
    const body: RegisterResponse = { user };

    response.status(201).json(body);
  };
}
