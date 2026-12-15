import { prisma } from '../config/database.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';
import type { TiptapDocument } from '../types/note.js';

export interface NoteRecord {
  id: string;
  title: string;
  content: Prisma.JsonValue;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateNoteInput {
  title: string;
  content: TiptapDocument;
}

export interface UpdateNoteInput {
  title?: string;
  content?: TiptapDocument;
}

export interface NoteRepository {
  create(userId: string, input: CreateNoteInput): Promise<NoteRecord>;
  listByUser(userId: string): Promise<NoteRecord[]>;
  findByIdForUser(userId: string, noteId: string): Promise<NoteRecord | null>;
  updateForUser(
    userId: string,
    noteId: string,
    input: UpdateNoteInput,
  ): Promise<NoteRecord | null>;
  deleteForUser(userId: string, noteId: string): Promise<boolean>;
}

const noteSelect = {
  id: true,
  title: true,
  content: true,
  isPinned: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.NoteSelect;

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2025'
  );
}

// Content has already passed the rich-text validator, so it only contains JSON
// values. Prisma's input type cannot express that through an interface type.
function toJsonInput(content: TiptapDocument): Prisma.InputJsonValue {
  return content as unknown as Prisma.InputJsonValue;
}

export function createNoteRepository(client: PrismaClient = prisma): NoteRepository {
  return {
    async create(userId, input) {
      return client.note.create({
        data: {
          userId,
          title: input.title,
          content: toJsonInput(input.content),
        },
        select: noteSelect,
      });
    },

    async listByUser(userId) {
      return client.note.findMany({
        where: { userId },
        select: noteSelect,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      });
    },

    async findByIdForUser(userId, noteId) {
      return client.note.findFirst({
        where: { id: noteId, userId },
        select: noteSelect,
      });
    },

    async updateForUser(userId, noteId, input) {
      const data: Prisma.NoteUpdateInput = {};

      if (input.title !== undefined) {
        data.title = input.title;
      }

      if (input.content !== undefined) {
        data.content = toJsonInput(input.content);
      }

      try {
        return await client.note.update({
          where: { id: noteId, userId },
          data,
          select: noteSelect,
        });
      } catch (error) {
        if (isRecordNotFoundError(error)) {
          return null;
        }

        throw error;
      }
    },

    async deleteForUser(userId, noteId) {
      try {
        await client.note.delete({
          where: { id: noteId, userId },
          select: { id: true },
        });

        return true;
      } catch (error) {
        if (isRecordNotFoundError(error)) {
          return false;
        }

        throw error;
      }
    },
  };
}

export const noteRepository = createNoteRepository();
