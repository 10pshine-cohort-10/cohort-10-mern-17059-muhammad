import {
  DuplicateTagNameError,
  tagRepository,
  type TagRecord,
  type TagRepository,
} from '../repositories/tag.repository.js';
import type { TagDto } from '../types/api.js';
import { AppError } from '../utils/app-error.js';
import { normalizeTagName } from '../utils/tag-name.js';
import type { TagInput } from '../validators/tag.validator.js';

export interface TagService {
  create(userId: string, input: TagInput): Promise<TagDto>;
  list(userId: string): Promise<TagDto[]>;
  rename(userId: string, tagId: string, input: TagInput): Promise<TagDto>;
  remove(userId: string, tagId: string): Promise<void>;
}

function tagNotFoundError(): AppError {
  return new AppError(404, 'NOT_FOUND', 'The requested resource was not found.');
}

function duplicateTagNameError(): AppError {
  return new AppError(409, 'TAG_ALREADY_EXISTS', 'A tag with that name already exists.');
}

function toTagDto(tag: TagRecord): TagDto {
  return {
    id: tag.id,
    name: tag.name,
    createdAt: tag.createdAt.toISOString(),
  };
}

export function createTagService(tags: TagRepository = tagRepository): TagService {
  return {
    async create(userId, input) {
      try {
        const tag = await tags.create(userId, {
          name: input.name,
          normalizedName: normalizeTagName(input.name),
        });

        return toTagDto(tag);
      } catch (error) {
        if (error instanceof DuplicateTagNameError) {
          throw duplicateTagNameError();
        }

        throw error;
      }
    },

    async list(userId) {
      const records = await tags.listByUser(userId);

      return records.map(toTagDto);
    },

    async rename(userId, tagId, input) {
      try {
        const tag = await tags.renameForUser(userId, tagId, {
          name: input.name,
          normalizedName: normalizeTagName(input.name),
        });

        if (tag === null) {
          throw tagNotFoundError();
        }

        return toTagDto(tag);
      } catch (error) {
        if (error instanceof DuplicateTagNameError) {
          throw duplicateTagNameError();
        }

        throw error;
      }
    },

    async remove(userId, tagId) {
      const deleted = await tags.deleteForUser(userId, tagId);

      if (!deleted) {
        throw tagNotFoundError();
      }
    },
  };
}

export const tagService = createTagService();
