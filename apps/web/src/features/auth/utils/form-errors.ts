import { ApiError } from '../../../lib/api';
import type { FieldErrors } from '../validation';

export function getAuthErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong. Please try again.';
  }

  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'Email or password is incorrect.';
    case 'EMAIL_ALREADY_EXISTS':
      return 'An account with this email already exists.';
    case 'RATE_LIMITED':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'NETWORK_ERROR':
      return error.message;
    case 'VALIDATION_ERROR':
      return error.message;
    default:
      return error.status >= 500
        ? 'The server could not complete your request. Please try again shortly.'
        : error.message;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getFieldErrors<TField extends string>(
  error: unknown,
  allowedFields: readonly TField[],
): FieldErrors<TField> {
  if (!(error instanceof ApiError)) {
    return {};
  }

  const errors: FieldErrors<TField> = {};

  for (const detail of error.details) {
    if (!isRecord(detail)) {
      continue;
    }

    const { field, message } = detail;

    if (
      typeof field === 'string' &&
      typeof message === 'string' &&
      (allowedFields as readonly string[]).includes(field)
    ) {
      errors[field as TField] = message;
    }
  }

  return errors;
}
