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

export function getTagErrorMessage(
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
      return 'This tag could not be found. It may have been deleted.';
    case 'TAG_ALREADY_EXISTS':
      return 'A tag with that name already exists.';
    case 'VALIDATION_ERROR':
      return firstDetailMessage(error) ?? error.message;
    default:
      return error.status >= 500
        ? 'The server could not complete the request. Please try again shortly.'
        : error.message;
  }
}

export function getTagFieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiError)) {
    return undefined;
  }

  for (const detail of error.details) {
    if (isRecord(detail) && detail.field === field && typeof detail.message === 'string') {
      return detail.message;
    }
  }

  return undefined;
}
