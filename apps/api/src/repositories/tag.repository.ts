import { prisma } from '../config/database.js';
import type { Prisma, PrismaClient } from '../generated/prisma/client.js';

export interface TagRecord {
  id: string;
  name: string;
  normalizedName: string;
  createdAt: Date;
}

export interface CreateTagRecordInput {
  name: string;
  normalizedName: string;
}

export interface RenameTagRecordInput {
  name: string;
  normalizedName: string;
}

export interface TagRepository {
  create(userId: string, input: CreateTagRecordInput): Promise<TagRecord>;
  listByUser(userId: string): Promise<TagRecord[]>;
  findByIdForUser(userId: string, tagId: string): Promise<TagRecord | null>;
  findManyByIdsForUser(userId: string, tagIds: string[]): Promise<TagRecord[]>;
  renameForUser(
    userId: string,
    tagId: string,
    input: RenameTagRecordInput,
  ): Promise<TagRecord | null>;
  deleteForUser(userId: string, tagId: string): Promise<boolean>;
}

export class DuplicateTagNameError extends Error {
  constructor() {
    super('A tag with this normalized name already exists.');
    this.name = 'DuplicateTagNameError';
    Error.captureStackTrace(this, DuplicateTagNameError);
  }
}

const tagSelect = {
  id: true,
  name: true,
  normalizedName: true,
  createdAt: true,
} satisfies Prisma.TagSelect;

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2002'
  );
}

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 'P2025'
  );
}

export function createTagRepository(client: PrismaClient = prisma): TagRepository {
  return {
    async create(userId, input) {
      try {
        return await client.tag.create({
          data: {
            userId,
            name: input.name,
            normalizedName: input.normalizedName,
          },
          select: tagSelect,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new DuplicateTagNameError();
        }

        throw error;
      }
    },

    async listByUser(userId) {
      return client.tag.findMany({
        where: { userId },
        select: tagSelect,
        orderBy: [{ name: 'asc' }, { createdAt: 'asc' }],
      });
    },

    async findByIdForUser(userId, tagId) {
      return client.tag.findFirst({
        where: { id: tagId, userId },
        select: tagSelect,
      });
    },

    async findManyByIdsForUser(userId, tagIds) {
      return client.tag.findMany({
        where: { id: { in: tagIds }, userId },
        select: tagSelect,
      });
    },

    async renameForUser(userId, tagId, input) {
      try {
        return await client.tag.update({
          where: { id: tagId, userId },
          data: {
            name: input.name,
            normalizedName: input.normalizedName,
          },
          select: tagSelect,
        });
      } catch (error) {
        if (isUniqueConstraintError(error)) {
          throw new DuplicateTagNameError();
        }

        if (isRecordNotFoundError(error)) {
          return null;
        }

        throw error;
      }
    },

    async deleteForUser(userId, tagId) {
      try {
        await client.tag.delete({
          where: { id: tagId, userId },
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

export const tagRepository = createTagRepository();
