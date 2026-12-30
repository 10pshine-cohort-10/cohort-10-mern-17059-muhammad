import { notesExport } from '../config/notes.js';
import {
  noteRepository,
  TagOwnershipError,
  type NoteRecord,
  type NoteRepository,
} from '../repositories/note.repository.js';
import type {
  ImportSummary,
  NoteDto,
  NotesExportResponse,
} from '../types/api.js';
import type { TiptapDocument } from '../types/note.js';
import { AppError } from '../utils/app-error.js';
import type { ImportNotesInput } from '../validators/import.validator.js';
import type {
  CreateNoteInput,
  NoteListQuery,
  NoteTagsInput,
  UpdateNoteInput,
} from '../validators/note.validator.js';

export interface NoteService {
  create(userId: string, input: CreateNoteInput): Promise<NoteDto>;
  list(userId: string, query?: NoteListQuery): Promise<NoteDto[]>;
  get(userId: string, noteId: string): Promise<NoteDto>;
  update(userId: string, noteId: string, input: UpdateNoteInput): Promise<NoteDto>;
  remove(userId: string, noteId: string): Promise<void>;
  setTags(userId: string, noteId: string, input: NoteTagsInput): Promise<NoteDto>;
  removeTag(userId: string, noteId: string, tagId: string): Promise<void>;
  exportNotes(userId: string): Promise<NotesExportResponse>;
  importNotes(userId: string, input: ImportNotesInput): Promise<ImportSummary>;
}

function noteNotFoundError(): AppError {
  return new AppError(404, 'NOT_FOUND', 'The requested resource was not found.');
}

function toNoteDto(note: NoteRecord): NoteDto {
  return {
    id: note.id,
    title: note.title,
    content: note.content as unknown as TiptapDocument,
    isPinned: note.isPinned,
    isArchived: note.isArchived,
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    tags: note.tags.map((tag) => ({ id: tag.id, name: tag.name })),
  };
}

export function createNoteService(notes: NoteRepository = noteRepository): NoteService {
  return {
    async create(userId, input) {
      const note = await notes.create(userId, input);

      return toNoteDto(note);
    },

    async list(userId, query = {}) {
      const records = await notes.listByUser(userId, query);

      return records.map(toNoteDto);
    },

    async get(userId, noteId) {
      const note = await notes.findByIdForUser(userId, noteId);

      if (note === null) {
        throw noteNotFoundError();
      }

      return toNoteDto(note);
    },

    async update(userId, noteId, input) {
      const note = await notes.updateForUser(userId, noteId, input);

      if (note === null) {
        throw noteNotFoundError();
      }

      return toNoteDto(note);
    },

    async remove(userId, noteId) {
      const deleted = await notes.deleteForUser(userId, noteId);

      if (!deleted) {
        throw noteNotFoundError();
      }
    },

    async setTags(userId, noteId, input) {
      try {
        const note = await notes.setTagsForUser(userId, noteId, input.tagIds);

        if (note === null) {
          throw noteNotFoundError();
        }

        return toNoteDto(note);
      } catch (error) {
        if (error instanceof TagOwnershipError) {
          throw noteNotFoundError();
        }

        throw error;
      }
    },

    async removeTag(userId, noteId, tagId) {
      const removed = await notes.removeTagForUser(userId, noteId, tagId);

      if (!removed) {
        throw noteNotFoundError();
      }
    },

    async exportNotes(userId) {
      const records = await notes.listByUser(userId);

      return {
        format: notesExport.format,
        version: notesExport.version,
        exportedAt: new Date().toISOString(),
        notes: records.map((note) => ({
          title: note.title,
          content: note.content as unknown as TiptapDocument,
          isPinned: note.isPinned,
          isArchived: note.isArchived,
          createdAt: note.createdAt.toISOString(),
          updatedAt: note.updatedAt.toISOString(),
          tags: note.tags.map((tag) => tag.name),
        })),
      };
    },

    async importNotes(userId, input) {
      return notes.importNotes(userId, input);
    },
  };
}

export const noteService = createNoteService();
