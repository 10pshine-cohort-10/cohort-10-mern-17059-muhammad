import {
  noteRepository,
  type NoteRecord,
  type NoteRepository,
} from '../repositories/note.repository.js';
import type { NoteDto } from '../types/api.js';
import type { TiptapDocument } from '../types/note.js';
import { AppError } from '../utils/app-error.js';
import type {
  CreateNoteInput,
  UpdateNoteInput,
} from '../validators/note.validator.js';

export interface NoteService {
  create(userId: string, input: CreateNoteInput): Promise<NoteDto>;
  list(userId: string): Promise<NoteDto[]>;
  get(userId: string, noteId: string): Promise<NoteDto>;
  update(userId: string, noteId: string, input: UpdateNoteInput): Promise<NoteDto>;
  remove(userId: string, noteId: string): Promise<void>;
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
  };
}

export function createNoteService(notes: NoteRepository = noteRepository): NoteService {
  return {
    async create(userId, input) {
      const note = await notes.create(userId, input);

      return toNoteDto(note);
    },

    async list(userId) {
      const records = await notes.listByUser(userId);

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
  };
}

export const noteService = createNoteService();
