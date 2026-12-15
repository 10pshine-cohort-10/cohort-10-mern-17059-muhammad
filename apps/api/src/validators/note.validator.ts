import { z } from 'zod';
import { noteRules } from '../config/notes.js';
import type { TiptapDocument } from '../types/note.js';
import { AppError } from '../utils/app-error.js';
import { parseBody } from './parse-body.js';

const noteTypePattern = /^[A-Za-z][A-Za-z0-9_-]*$/;
const documentKeys = new Set(['type', 'content']);
const nodeKeys = new Set(['type', 'text', 'attrs', 'marks', 'content']);
const markKeys = new Set(['type', 'attrs']);

interface ValidationState {
  nodeCount: number;
  textLength: number;
}

function contentError(message: string): AppError {
  return new AppError(400, 'VALIDATION_ERROR', 'Please check the submitted information.', [
    { field: 'content', message },
  ]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
  label: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw contentError(`${label} contains an unsupported field.`);
    }
  }
}

function validateJsonValue(value: unknown, depth: number): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw contentError('Rich-text attributes must contain valid JSON values.');
    }

    return;
  }

  if (depth > noteRules.contentMaxAttributeDepth) {
    throw contentError('Rich-text attributes are nested too deeply.');
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      validateJsonValue(item, depth + 1);
    }

    return;
  }

  if (isRecord(value)) {
    for (const item of Object.values(value)) {
      validateJsonValue(item, depth + 1);
    }

    return;
  }

  throw contentError('Rich-text attributes must contain valid JSON values.');
}

function validateType(value: unknown, label: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > noteRules.contentMaxTypeLength ||
    !noteTypePattern.test(value)
  ) {
    throw contentError(`${label} must have a valid type.`);
  }

  return value;
}

function validateMark(mark: unknown): void {
  if (!isRecord(mark)) {
    throw contentError('Each rich-text mark must be an object.');
  }

  rejectUnknownKeys(mark, markKeys, 'A rich-text mark');
  validateType(mark.type, 'Each rich-text mark');

  if (mark.attrs !== undefined) {
    if (!isRecord(mark.attrs)) {
      throw contentError('Rich-text mark attributes must be an object.');
    }

    validateJsonValue(mark.attrs, 0);
  }
}

function validateNode(node: unknown, depth: number, state: ValidationState): void {
  if (depth > noteRules.contentMaxDepth) {
    throw contentError('Rich-text content is nested too deeply.');
  }

  if (!isRecord(node)) {
    throw contentError('Each rich-text node must be an object.');
  }

  state.nodeCount += 1;

  if (state.nodeCount > noteRules.contentMaxNodes) {
    throw contentError('Rich-text content contains too many nodes.');
  }

  rejectUnknownKeys(node, nodeKeys, 'A rich-text node');
  const type = validateType(node.type, 'Each rich-text node');

  if (node.attrs !== undefined) {
    if (!isRecord(node.attrs)) {
      throw contentError('Rich-text node attributes must be an object.');
    }

    validateJsonValue(node.attrs, 0);
  }

  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks) || node.marks.length > noteRules.contentMaxMarksPerNode) {
      throw contentError('Rich-text marks must be an array within the allowed size.');
    }

    for (const mark of node.marks) {
      validateMark(mark);
    }
  }

  const hasText = node.text !== undefined;
  const hasContent = node.content !== undefined;

  if (hasText && hasContent) {
    throw contentError('A rich-text node cannot contain both text and child nodes.');
  }

  if (type === 'text') {
    if (typeof node.text !== 'string') {
      throw contentError('Every text node must contain a text string.');
    }

    state.textLength += node.text.length;

    if (state.textLength > noteRules.contentMaxTextLength) {
      throw contentError('Rich-text content contains too much text.');
    }

    return;
  }

  if (hasText) {
    throw contentError('Only text nodes may contain a text value.');
  }

  if (hasContent) {
    if (!Array.isArray(node.content)) {
      throw contentError('Rich-text node content must be an array of nodes.');
    }

    for (const child of node.content) {
      validateNode(child, depth + 1, state);
    }
  }
}

function parseNoteContent(input: unknown): TiptapDocument {
  if (!isRecord(input)) {
    throw contentError('Content must be a Tiptap JSON document.');
  }

  let serialized: string | undefined;

  try {
    serialized = JSON.stringify(input);
  } catch {
    throw contentError('Content must be valid JSON.');
  }

  if (
    serialized === undefined ||
    Buffer.byteLength(serialized, 'utf8') > noteRules.contentMaxBytes
  ) {
    throw contentError(
      `Content must be at most ${Math.round(noteRules.contentMaxBytes / 1024)} KB.`,
    );
  }

  rejectUnknownKeys(input, documentKeys, 'The rich-text document');

  if (input.type !== 'doc') {
    throw contentError('Content must be a Tiptap document with type "doc".');
  }

  const state: ValidationState = { nodeCount: 0, textLength: 0 };

  if (input.content !== undefined) {
    if (!Array.isArray(input.content)) {
      throw contentError('Document content must be an array of nodes.');
    }

    for (const node of input.content) {
      validateNode(node, 1, state);
    }
  }

  return input as unknown as TiptapDocument;
}

const titleSchema = z
  .string({ error: 'Title is required.' })
  .trim()
  .min(1, 'Title is required.')
  .max(
    noteRules.titleMaxLength,
    `Title must be at most ${noteRules.titleMaxLength} characters.`,
  );

const requiredContentSchema = z
  .unknown()
  .refine((value) => value !== undefined, { error: 'Content is required.' });

const createNoteSchema = z
  .object({
    title: titleSchema,
    content: requiredContentSchema,
  })
  .strict();

const updateNoteSchema = z
  .object({
    title: titleSchema.optional(),
    content: requiredContentSchema.optional(),
  })
  .strict()
  .refine((value) => value.title !== undefined || value.content !== undefined, {
    error: 'Provide at least one of title or content.',
  });

const noteIdSchema = z.uuid({ error: 'Enter a valid note ID.' });

export interface CreateNoteInput {
  title: string;
  content: TiptapDocument;
}

export interface UpdateNoteInput {
  title?: string;
  content?: TiptapDocument;
}

export function parseCreateNoteInput(input: unknown): CreateNoteInput {
  const body = parseBody(createNoteSchema, input);

  return {
    title: body.title,
    content: parseNoteContent(body.content),
  };
}

export function parseUpdateNoteInput(input: unknown): UpdateNoteInput {
  const body = parseBody(updateNoteSchema, input);
  const result: UpdateNoteInput = {};

  if (body.title !== undefined) {
    result.title = body.title;
  }

  if (body.content !== undefined) {
    result.content = parseNoteContent(body.content);
  }

  return result;
}

export function parseNoteId(input: unknown): string {
  const result = noteIdSchema.safeParse(input);

  if (!result.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Please check the submitted information.', [
      { field: 'id', message: 'Enter a valid note ID.' },
    ]);
  }

  return result.data;
}
