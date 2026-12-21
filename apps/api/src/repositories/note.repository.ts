import { prisma } from '../config/database.js';
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import type { TiptapDocument } from '../types/note.js';
import { normalizeTagName } from '../utils/tag-name.js';

export interface NoteTagRecord {
  id: string;
  name: string;
}

export interface NoteRecord {
  id: string;
  title: string;
  content: Prisma.JsonValue;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
  tags: NoteTagRecord[];
}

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

export interface NoteListFilters {
  search?: string;
  tagId?: string;
  isPinned?: boolean;
  isArchived?: boolean;
}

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

export interface ImportNotesResult {
  notesImported: number;
  tagsCreated: number;
  tagsReused: number;
}

export interface NoteRepository {
  create(userId: string, input: CreateNoteInput): Promise<NoteRecord>;
  listByUser(userId: string, filters?: NoteListFilters): Promise<NoteRecord[]>;
  findByIdForUser(userId: string, noteId: string): Promise<NoteRecord | null>;
  updateForUser(
    userId: string,
    noteId: string,
    input: UpdateNoteInput,
  ): Promise<NoteRecord | null>;
  deleteForUser(userId: string, noteId: string): Promise<boolean>;
  setTagsForUser(
    userId: string,
    noteId: string,
    tagIds: string[],
  ): Promise<NoteRecord | null>;
  removeTagForUser(userId: string, noteId: string, tagId: string): Promise<boolean>;
  importNotes(userId: string, input: ImportNotesInput): Promise<ImportNotesResult>;
}

export class TagOwnershipError extends Error {
  constructor() {
    super('One or more tags do not belong to the authenticated user.');
    this.name = 'TagOwnershipError';
    Error.captureStackTrace(this, TagOwnershipError);
  }
}

const noteSelect = {
  id: true,
  title: true,
  content: true,
  isPinned: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
  tags: {
    select: {
      tag: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      tag: {
        name: 'asc',
      },
    },
  },
} satisfies Prisma.NoteSelect;

type NoteRow = Prisma.NoteGetPayload<{ select: typeof noteSelect }>;

function toNoteRecord(row: NoteRow): NoteRecord {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    isPinned: row.isPinned,
    isArchived: row.isArchived,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tags: row.tags.map(({ tag }) => ({ id: tag.id, name: tag.name })),
  };
}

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

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

async function listWithSearch(
  client: PrismaClient,
  userId: string,
  filters: NoteListFilters,
): Promise<NoteRecord[]> {
  const pattern = `%${escapeLikePattern(filters.search ?? '')}%`;
  const conditions: Prisma.Sql[] = [Prisma.sql`n."userId" = ${userId}::uuid`];

  conditions.push(
    Prisma.sql`(
      n."title" ILIKE ${pattern}
      OR EXISTS (
        SELECT 1
        FROM jsonb_path_query(n."content", '$.** ? (@.type == "text").text') AS text_value
        WHERE text_value #>> '{}' ILIKE ${pattern}
      )
    )`,
  );

  if (filters.tagId !== undefined) {
    conditions.push(
      Prisma.sql`EXISTS (
        SELECT 1 FROM "NoteTag" filter_nt
        WHERE filter_nt."noteId" = n."id" AND filter_nt."tagId" = ${filters.tagId}::uuid
      )`,
    );
  }

  if (filters.isPinned !== undefined) {
    conditions.push(Prisma.sql`n."isPinned" = ${filters.isPinned}`);
  }

  if (filters.isArchived !== undefined) {
    conditions.push(Prisma.sql`n."isArchived" = ${filters.isArchived}`);
  }

  const where = Prisma.join(conditions, ' AND ');

  return client.$queryRaw<NoteRecord[]>`
    SELECT
      n."id",
      n."title",
      n."content",
      n."isPinned",
      n."isArchived",
      n."createdAt",
      n."updatedAt",
      COALESCE(
        (
          SELECT json_agg(json_build_object('id', t."id", 'name', t."name") ORDER BY t."name")
          FROM "NoteTag" nt
          JOIN "Tag" t ON t."id" = nt."tagId"
          WHERE nt."noteId" = n."id"
        ),
        '[]'::json
      ) AS tags
    FROM "Note" n
    WHERE ${where}
    ORDER BY n."updatedAt" DESC, n."createdAt" DESC
  `;
}

export function createNoteRepository(client: PrismaClient = prisma): NoteRepository {
  return {
    async create(userId, input) {
      const row = await client.note.create({
        data: {
          userId,
          title: input.title,
          content: toJsonInput(input.content),
        },
        select: noteSelect,
      });

      return toNoteRecord(row);
    },

    async listByUser(userId, filters = {}) {
      if (filters.search !== undefined) {
        return listWithSearch(client, userId, filters);
      }

      const where: Prisma.NoteWhereInput = { userId };

      if (filters.tagId !== undefined) {
        where.tags = { some: { tagId: filters.tagId } };
      }

      if (filters.isPinned !== undefined) {
        where.isPinned = filters.isPinned;
      }

      if (filters.isArchived !== undefined) {
        where.isArchived = filters.isArchived;
      }

      const rows = await client.note.findMany({
        where,
        select: noteSelect,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      });

      return rows.map(toNoteRecord);
    },

    async findByIdForUser(userId, noteId) {
      const row = await client.note.findFirst({
        where: { id: noteId, userId },
        select: noteSelect,
      });

      return row === null ? null : toNoteRecord(row);
    },

    async updateForUser(userId, noteId, input) {
      const data: Prisma.NoteUpdateInput = {};

      if (input.title !== undefined) {
        data.title = input.title;
      }

      if (input.content !== undefined) {
        data.content = toJsonInput(input.content);
      }

      if (input.isPinned !== undefined) {
        data.isPinned = input.isPinned;
      }

      if (input.isArchived !== undefined) {
        data.isArchived = input.isArchived;
      }

      try {
        const row = await client.note.update({
          where: { id: noteId, userId },
          data,
          select: noteSelect,
        });

        return toNoteRecord(row);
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

    async setTagsForUser(userId, noteId, tagIds) {
      return client.$transaction(async (tx) => {
        const note = await tx.note.findFirst({
          where: { id: noteId, userId },
          select: { id: true },
        });

        if (note === null) {
          return null;
        }

        if (tagIds.length > 0) {
          const ownedTags = await tx.tag.findMany({
            where: { id: { in: tagIds }, userId },
            select: { id: true },
          });

          if (ownedTags.length !== tagIds.length) {
            throw new TagOwnershipError();
          }
        }

        await tx.noteTag.deleteMany({ where: { noteId } });

        if (tagIds.length > 0) {
          await tx.noteTag.createMany({
            data: tagIds.map((tagId) => ({ noteId, tagId })),
          });
        }

        const row = await tx.note.update({
          where: { id: noteId },
          data: { updatedAt: new Date() },
          select: noteSelect,
        });

        return toNoteRecord(row);
      });
    },

    async removeTagForUser(userId, noteId, tagId) {
      return client.$transaction(async (tx) => {
        const note = await tx.note.findFirst({
          where: { id: noteId, userId },
          select: { id: true },
        });

        if (note === null) {
          return false;
        }

        const { count } = await tx.noteTag.deleteMany({ where: { noteId, tagId } });

        if (count > 0) {
          await tx.note.update({
            where: { id: noteId },
            data: { updatedAt: new Date() },
            select: { id: true },
          });
        }

        return true;
      });
    },

    async importNotes(userId, input) {
      return client.$transaction(
        async (tx) => {
          const displayNames = new Map<string, string>();

          for (const note of input.notes) {
            for (const name of note.tags) {
              const normalizedName = normalizeTagName(name);

              if (!displayNames.has(normalizedName)) {
                displayNames.set(normalizedName, name);
              }
            }
          }

          const normalizedNames = [...displayNames.keys()];
          const tagIdsByName = new Map<string, string>();
          let tagsCreated = 0;

          if (normalizedNames.length > 0) {
            const existingTags = await tx.tag.findMany({
              where: { userId, normalizedName: { in: normalizedNames } },
              select: { id: true, normalizedName: true },
            });

            for (const tag of existingTags) {
              tagIdsByName.set(tag.normalizedName, tag.id);
            }

            const missingNames = normalizedNames.filter(
              (normalizedName) => !tagIdsByName.has(normalizedName),
            );

            if (missingNames.length > 0) {
              const { count } = await tx.tag.createMany({
                data: missingNames.map((normalizedName) => ({
                  userId,
                  name: displayNames.get(normalizedName) ?? normalizedName,
                  normalizedName,
                })),
                skipDuplicates: true,
              });

              tagsCreated = count;

              const createdTags = await tx.tag.findMany({
                where: { userId, normalizedName: { in: missingNames } },
                select: { id: true, normalizedName: true },
              });

              for (const tag of createdTags) {
                tagIdsByName.set(tag.normalizedName, tag.id);
              }
            }
          }

          let notesImported = 0;
          const noteTags: Array<{ noteId: string; tagId: string }> = [];

          for (const note of input.notes) {
            const created = await tx.note.create({
              data: {
                userId,
                title: note.title,
                content: toJsonInput(note.content),
                isPinned: note.isPinned,
                isArchived: note.isArchived,
                createdAt: note.createdAt,
                updatedAt: note.updatedAt,
              },
              select: { id: true },
            });

            notesImported += 1;

            for (const name of note.tags) {
              const tagId = tagIdsByName.get(normalizeTagName(name));

              if (tagId === undefined) {
                throw new Error('An imported tag could not be resolved.');
              }

              noteTags.push({ noteId: created.id, tagId });
            }
          }

          const batchSize = 5_000;

          for (let index = 0; index < noteTags.length; index += batchSize) {
            await tx.noteTag.createMany({
              data: noteTags.slice(index, index + batchSize),
            });
          }

          return {
            notesImported,
            tagsCreated,
            tagsReused: normalizedNames.length - tagsCreated,
          };
        },
        { maxWait: 5_000, timeout: 30_000 },
      );
    },
  };
}

export const noteRepository = createNoteRepository();
