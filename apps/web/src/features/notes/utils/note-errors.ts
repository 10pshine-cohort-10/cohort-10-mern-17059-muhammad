import { ApiError } from '../../../lib/api';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function firstDetailMessage(error: ApiError): string | undefined {
  for (const detail of error.details) {
    if (isRecord(detail) && typeof detail.message === 'string') {
      return detail.message;
    }
  }

  return undefined;
}

export function getNoteErrorMessage(
  error: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!(error instanceof ApiError)) {
    return fallback;
  }

  switch (error.code) {
    case 'NETWORK_ERROR':
      return error.message;
    case 'NOT_FOUND':
      return 'This note could not be found. It may have been deleted.';
    case 'PAYLOAD_TOO_LARGE':
      return 'This note is too large to save. Try shortening its content.';
    case 'VALIDATION_ERROR':
      return firstDetailMessage(error) ?? error.message;
    default:
      return error.status >= 500
        ? 'The server could not complete the request. Please try again shortly.'
        : error.message;
  }
}

export function getNoteFieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) {
    return undefined;
  }

  for (const detail of error.details) {
    if (!isRecord(detail)) {
      continue;
    }

    if (detail.field === field && typeof detail.message === 'string') {
      return detail.message;
    }
  }

  return undefined;
}
