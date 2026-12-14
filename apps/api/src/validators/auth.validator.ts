import { z } from 'zod';
import { accountRules } from '../config/auth.js';
import type { ValidationErrorDetail } from '../types/api.js';
import { AppError } from '../utils/app-error.js';

export const registerSchema = z
  .object({
    name: z
      .string({ error: 'Name is required.' })
      .trim()
      .min(1, 'Name is required.')
      .max(accountRules.nameMaxLength, `Name must be at most ${accountRules.nameMaxLength} characters.`),
    email: z
      .string({ error: 'Email is required.' })
      .trim()
      .toLowerCase()
      .pipe(
        z
          .email({ error: 'Enter a valid email address.' })
          .max(accountRules.emailMaxLength, `Email must be at most ${accountRules.emailMaxLength} characters.`),
      ),
    password: z
      .string({ error: 'Password is required.' })
      .min(
        accountRules.passwordMinLength,
        `Password must be at least ${accountRules.passwordMinLength} characters.`,
      )
      .max(
        accountRules.passwordMaxLength,
        `Password must be at most ${accountRules.passwordMaxLength} characters.`,
      ),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;

export function parseRegisterInput(input: unknown): RegisterInput {
  const result = registerSchema.safeParse(input === undefined ? {} : input);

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
