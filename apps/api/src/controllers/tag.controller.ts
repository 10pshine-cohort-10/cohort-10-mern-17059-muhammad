import type { Request, RequestHandler } from 'express';
import { requireAuthContext } from '../middleware/authenticate.js';
import type { TagService } from '../services/tag.service.js';
import type { TagListResponse, TagResponse } from '../types/api.js';
import {
  parseCreateTagInput,
  parseRenameTagInput,
  parseTagId,
} from '../validators/tag.validator.js';

function getTagId(request: Request): string {
  return parseTagId(request.params.id);
}

export function createCreateTagController(service: TagService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const tag = await service.create(userId, parseCreateTagInput(request.body as unknown));
    const body: TagResponse = { tag };

    response.status(201).json(body);
  };
}

export function createListTagsController(service: TagService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const tags = await service.list(userId);
    const body: TagListResponse = { tags };

    response.status(200).json(body);
  };
}

export function createRenameTagController(service: TagService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const tag = await service.rename(
      userId,
      getTagId(request),
      parseRenameTagInput(request.body as unknown),
    );
    const body: TagResponse = { tag };

    response.status(200).json(body);
  };
}

export function createDeleteTagController(service: TagService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    await service.remove(userId, getTagId(request));

    response.status(204).end();
  };
}
