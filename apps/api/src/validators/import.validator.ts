import { z } from 'zod';
import { noteRules, notesExport } from '../config/notes.js';
import { tagRules } from '../config/tags.js';
import type { TiptapDocument } from '../types/note.js';
import { dedupeTagNames } from '../utils/tag-name.js';
import { tagNameSchema } from './tag.validator.js';
import { parseBody } from './parse-body.js';
import { noteTitleSchema, parseNoteContent } from './note.validator.js';

const importNoteSchema = z
  .object({
    title: noteTitleSchema,
    content: z.unknown(),
    isPinned: z.boolean({ error: 'isPinned must be a boolean.' }),
    isArchived: z.boolean({ error: 'isArchived must be a boolean.' }),
    createdAt: z.iso.datetime({ error: 'createdAt must be an ISO 8601 timestamp.' }),
    updatedAt: z.iso.datetime({ error: 'updatedAt must be an ISO 8601 timestamp.' }),
    tags: z
      .array(tagNameSchema, { error: 'tags must be an array of tag names.' })
      .max(tagRules.maxPerNote, `A note can have at most ${tagRules.maxPerNote} tags.`),
  })
  .strict();

const importDocumentSchema = z
  .object({
    format: z.literal(notesExport.format, { error: 'Unsupported export format.' }),
    version: z.literal(notesExport.version, { error: 'Unsupported export version.' }),
    exportedAt: z.iso.datetime({ error: 'exportedAt must be an ISO 8601 timestamp.' }),
    notes: z
      .array(importNoteSchema, { error: 'notes must be an array.' })
      .max(
        noteRules.importMaxNotes,
        `A single import can contain at most ${noteRules.importMaxNotes} notes.`,
      ),
  })
  .strict();

export interface ImportNoteInput {
  title: string;
  content: TiptapDocument;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: string[];
}

export interface ImportNotesInput {
  notes: ImportNoteInput[];
}

export function parseImportNotesInput(input: unknown): ImportNotesInput {
  const document = parseBody(importDocumentSchema, input);

  return {
    notes: document.notes.map((note, index) => ({
      title: note.title,
      content: parseNoteContent(note.content, `notes.${index}.content`),
      isPinned: note.isPinned,
      isArchived: note.isArchived,
      createdAt: new Date(note.createdAt),
      updatedAt: new Date(note.updatedAt),
      tags: dedupeTagNames(note.tags),
    })),
  };
}
