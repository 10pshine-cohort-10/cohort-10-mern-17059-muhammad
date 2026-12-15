import { z } from 'zod';
import { noteRules } from '../config/notes.js';
import { tagRules } from '../config/tags.js';
import type { TiptapDocument } from '../types/note.js';
import { AppError } from '../utils/app-error.js';
import { parseBody } from './parse-body.js';

const noteTypePattern = /^[A-Za-z][A-Za-z0-9_-]*$/;
const documentKeys = new Set(['type', 'content']);
const nodeKeys = new Set(['type', 'text', 'attrs', 'marks', 'content']);
const markKeys = new Set(['type', 'attrs']);

interface ValidationState {
  field: string;
  nodeCount: number;
  textLength: number;
}

function contentError(field: string, message: string): AppError {
  return new AppError(400, 'VALIDATION_ERROR', 'Please check the submitted information.', [
    { field, message },
  ]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
  label: string,
  field: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw contentError(field, `${label} contains an unsupported field.`);
    }
  }
}

function validateJsonValue(value: unknown, depth: number, field: string): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw contentError(field, 'Rich-text attributes must contain valid JSON values.');
    }

    return;
  }

  if (depth > noteRules.contentMaxAttributeDepth) {
    throw contentError(field, 'Rich-text attributes are nested too deeply.');
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      validateJsonValue(item, depth + 1, field);
    }

    return;
  }

  if (isRecord(value)) {
    for (const item of Object.values(value)) {
      validateJsonValue(item, depth + 1, field);
    }

    return;
  }

  throw contentError(field, 'Rich-text attributes must contain valid JSON values.');
}

function validateType(value: unknown, label: string, field: string): string {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > noteRules.contentMaxTypeLength ||
    !noteTypePattern.test(value)
  ) {
    throw contentError(field, `${label} must have a valid type.`);
  }

  return value;
}

function validateMark(mark: unknown, field: string): void {
  if (!isRecord(mark)) {
    throw contentError(field, 'Each rich-text mark must be an object.');
  }

  rejectUnknownKeys(mark, markKeys, 'A rich-text mark', field);
  validateType(mark.type, 'Each rich-text mark', field);

  if (mark.attrs !== undefined) {
    if (!isRecord(mark.attrs)) {
      throw contentError(field, 'Rich-text mark attributes must be an object.');
    }

    validateJsonValue(mark.attrs, 0, field);
  }
}

function validateNode(node: unknown, depth: number, state: ValidationState): void {
  if (depth > noteRules.contentMaxDepth) {
    throw contentError(state.field, 'Rich-text content is nested too deeply.');
  }

  if (!isRecord(node)) {
    throw contentError(state.field, 'Each rich-text node must be an object.');
  }

  state.nodeCount += 1;

  if (state.nodeCount > noteRules.contentMaxNodes) {
    throw contentError(state.field, 'Rich-text content contains too many nodes.');
  }

  rejectUnknownKeys(node, nodeKeys, 'A rich-text node', state.field);
  const type = validateType(node.type, 'Each rich-text node', state.field);

  if (node.attrs !== undefined) {
    if (!isRecord(node.attrs)) {
      throw contentError(state.field, 'Rich-text node attributes must be an object.');
    }

    validateJsonValue(node.attrs, 0, state.field);
  }

  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks) || node.marks.length > noteRules.contentMaxMarksPerNode) {
      throw contentError(
        state.field,
        'Rich-text marks must be an array within the allowed size.',
      );
    }

    for (const mark of node.marks) {
      validateMark(mark, state.field);
    }
  }

  const hasText = node.text !== undefined;
  const hasContent = node.content !== undefined;

  if (hasText && hasContent) {
    throw contentError(
      state.field,
      'A rich-text node cannot contain both text and child nodes.',
    );
  }

  if (type === 'text') {
    if (typeof node.text !== 'string') {
      throw contentError(state.field, 'Every text node must contain a text string.');
    }

    state.textLength += node.text.length;

    if (state.textLength > noteRules.contentMaxTextLength) {
      throw contentError(state.field, 'Rich-text content contains too much text.');
    }

    return;
  }

  if (hasText) {
    throw contentError(state.field, 'Only text nodes may contain a text value.');
  }

  if (hasContent) {
    if (!Array.isArray(node.content)) {
      throw contentError(
        state.field,
        'Rich-text node content must be an array of nodes.',
      );
    }

    for (const child of node.content) {
      validateNode(child, depth + 1, state);
    }
  }
}

export function parseNoteContent(input: unknown, field = 'content'): TiptapDocument {
  if (!isRecord(input)) {
    throw contentError(field, 'Content must be a Tiptap JSON document.');
  }

  let serialized: string | undefined;

  try {
    serialized = JSON.stringify(input);
  } catch {
    throw contentError(field, 'Content must be valid JSON.');
  }

  if (
    serialized === undefined ||
    Buffer.byteLength(serialized, 'utf8') > noteRules.contentMaxBytes
  ) {
    throw contentError(
      field,
      `Content must be at most ${Math.round(noteRules.contentMaxBytes / 1024)} KB.`,
    );
  }

  rejectUnknownKeys(input, documentKeys, 'The rich-text document', field);

  if (input.type !== 'doc') {
    throw contentError(field, 'Content must be a Tiptap document with type "doc".');
  }

  const state: ValidationState = { field, nodeCount: 0, textLength: 0 };

  if (input.content !== undefined) {
    if (!Array.isArray(input.content)) {
      throw contentError(field, 'Document content must be an array of nodes.');
    }

    for (const node of input.content) {
      validateNode(node, 1, state);
    }
  }

  return input as unknown as TiptapDocument;
}

export const noteTitleSchema = z
  .string({ error: 'Title is required.' })
  .trim()
  .min(1, 'Title is required.')
  .max(
    noteRules.titleMaxLength,
    `Title must be at most ${noteRules.titleMaxLength} characters.`,
  );

export const noteContentSchema = z
  .unknown()
  .refine((value) => value !== undefined, { error: 'Content is required.' });

const createNoteSchema = z
  .object({
    title: noteTitleSchema,
    content: noteContentSchema,
  })
  .strict();

const updateNoteSchema = z
  .object({
    title: noteTitleSchema.optional(),
    content: noteContentSchema.optional(),
    isPinned: z.boolean({ error: 'isPinned must be a boolean.' }).optional(),
    isArchived: z.boolean({ error: 'isArchived must be a boolean.' }).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.title !== undefined ||
      value.content !== undefined ||
      value.isPinned !== undefined ||
      value.isArchived !== undefined,
    {
      error: 'Provide at least one of title, content, isPinned, or isArchived.',
    },
  );

const noteIdSchema = z.uuid({ error: 'Enter a valid note ID.' });

const booleanQuerySchema = z
  .enum(['true', 'false'], { error: 'Enter true or false.' })
  .transform((value) => value === 'true');

const noteListQuerySchema = z
  .object({
    search: z
      .string({ error: 'Search must be a string.' })
      .trim()
      .max(
        noteRules.searchMaxLength,
        `Search must be at most ${noteRules.searchMaxLength} characters.`,
      )
      .optional(),
    tagId: z.uuid({ error: 'Enter a valid tag ID.' }).optional(),
    isPinned: booleanQuerySchema.optional(),
    isArchived: booleanQuerySchema.optional(),
  })
  .strict();

const noteTagsSchema = z
  .object({
    tagIds: z
      .array(z.uuid({ error: 'Enter valid tag IDs.' }), {
        error: 'tagIds must be an array.',
      })
      .max(tagRules.maxPerNote, `A note can have at most ${tagRules.maxPerNote} tags.`),
  })
  .strict();

export interface CreateNoteInput {
  title: string;
  content: TiptapDocument;
}

export interface UpdateNoteInput {
  title?: string;
  content?: TiptapDocument;
  isPinned?: boolean;
  isArchived?: boolean;
}

export interface NoteListQuery {
  search?: string;
  tagId?: string;
  isPinned?: boolean;
  isArchived?: boolean;
}

export interface NoteTagsInput {
  tagIds: string[];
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

  if (body.isPinned !== undefined) {
    result.isPinned = body.isPinned;
  }

  if (body.isArchived !== undefined) {
    result.isArchived = body.isArchived;
  }

  return result;
}

export function parseNoteListQuery(input: unknown): NoteListQuery {
  const query = parseBody(noteListQuerySchema, input);
  const result: NoteListQuery = {};

  if (query.search !== undefined && query.search.length > 0) {
    result.search = query.search;
  }

  if (query.tagId !== undefined) {
    result.tagId = query.tagId;
  }

  if (query.isPinned !== undefined) {
    result.isPinned = query.isPinned;
  }

  if (query.isArchived !== undefined) {
    result.isArchived = query.isArchived;
  }

  return result;
}

export function parseNoteTagsInput(input: unknown): NoteTagsInput {
  const body = parseBody(noteTagsSchema, input);

  return { tagIds: [...new Set(body.tagIds)] };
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
