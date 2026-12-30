import type { ZodType } from 'zod';
import type { ValidationErrorDetail } from '../types/api.js';
import { AppError } from '../utils/app-error.js';

export function parseBody<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input === undefined ? {} : input);

  if (!result.success) {
    const details: ValidationErrorDetail[] = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : 'body',
      message: issue.message,
    }));

    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Please check the submitted information.',
      details,
    );
  }

  return result.data;
}
