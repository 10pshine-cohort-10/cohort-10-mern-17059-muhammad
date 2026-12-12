import type { ErrorRequestHandler } from 'express';
import type { ApiErrorResponse } from '../types/api.js';
import { AppError } from '../utils/app-error.js';
import { serializeError } from '../utils/serialize-error.js';
import { logger } from '../config/logger.js';

interface BodyParserError {
  type: string;
  status: number;
}

function isBodyParserError(error: unknown): error is BodyParserError {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const candidate = error as Record<string, unknown>;

  return typeof candidate.type === 'string' && typeof candidate.status === 'number';
}

function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (isBodyParserError(error)) {
    if (error.type === 'entity.parse.failed') {
      return new AppError(400, 'INVALID_JSON', 'The request body contains invalid JSON.');
    }

    if (error.type === 'entity.too.large') {
      return new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    }
  }

  return new AppError(500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred.');
}

export const errorHandler: ErrorRequestHandler = (error, request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  const appError = normalizeError(error);
  const isServerError = appError.statusCode >= 500;
  const requestId = request.id === undefined ? undefined : String(request.id);

  if (isServerError) {
    logger.error(
      {
        requestId,
        method: request.method,
        path: request.path,
        err: serializeError(error),
      },
      'Unhandled request error',
    );
  } else {
    logger.warn(
      {
        requestId,
        method: request.method,
        path: request.path,
        code: appError.code,
        statusCode: appError.statusCode,
      },
      'Request rejected',
    );
  }

  const body: ApiErrorResponse = {
    error: {
      code: appError.code,
      message: isServerError ? 'An unexpected error occurred.' : appError.message,
      details: isServerError ? [] : appError.details,
    },
  };

  response.status(appError.statusCode).json(body);
};
