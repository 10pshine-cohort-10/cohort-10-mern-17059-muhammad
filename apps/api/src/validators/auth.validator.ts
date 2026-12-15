import { z } from 'zod';
import { accountRules } from '../config/auth.js';
import { parseBody } from './parse-body.js';

const emailSchema = z
  .string({ error: 'Email is required.' })
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email({ error: 'Enter a valid email address.' })
      .max(accountRules.emailMaxLength, `Email must be at most ${accountRules.emailMaxLength} characters.`),
  );

export const registerSchema = z
  .object({
    name: z
      .string({ error: 'Name is required.' })
      .trim()
      .min(1, 'Name is required.')
      .max(accountRules.nameMaxLength, `Name must be at most ${accountRules.nameMaxLength} characters.`),
    email: emailSchema,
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

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z
      .string({ error: 'Password is required.' })
      .min(1, 'Password is required.')
      .max(
        accountRules.passwordMaxLength,
        `Password must be at most ${accountRules.passwordMaxLength} characters.`,
      ),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

export function parseRegisterInput(input: unknown): RegisterInput {
  return parseBody(registerSchema, input);
}

export function parseLoginInput(input: unknown): LoginInput {
  return parseBody(loginSchema, input);
}
