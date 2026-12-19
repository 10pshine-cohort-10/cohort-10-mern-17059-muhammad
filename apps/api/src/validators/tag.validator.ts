import { z } from 'zod';
import { tagRules } from '../config/tags.js';
import { AppError } from '../utils/app-error.js';
import { parseBody } from './parse-body.js';

const controlCharacterPattern = /[\u0000-\u001f\u007f]/;

export const tagNameSchema = z
  .string({ error: 'Tag name is required.' })
  .trim()
  .min(1, 'Tag name is required.')
  .max(tagRules.nameMaxLength, `Tag name must be at most ${tagRules.nameMaxLength} characters.`)
  .refine((value) => !controlCharacterPattern.test(value), {
    message: 'Tag name contains unsupported characters.',
  });

const tagBodySchema = z
  .object({
    name: tagNameSchema,
  })
  .strict();

const tagIdSchema = z.uuid({ error: 'Enter a valid tag ID.' });

export interface TagInput {
  name: string;
}

export function parseCreateTagInput(input: unknown): TagInput {
  return parseBody(tagBodySchema, input);
}

export function parseRenameTagInput(input: unknown): TagInput {
  return parseBody(tagBodySchema, input);
}

export function parseTagId(input: unknown): string {
  const result = tagIdSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the submitted information.', [
      { field: 'id', message: 'Enter a valid tag ID.' },
    ]);
  }

  return result.data;
}
