import { AppError } from './app-error.js';

export function unauthenticatedError(): AppError {
  return new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
}

export function forbiddenOriginError(): AppError {
  return new AppError(403, 'FORBIDDEN', 'This request is not allowed.');
}
