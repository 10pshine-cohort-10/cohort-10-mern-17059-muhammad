import type { Request, RequestHandler } from 'express';
import { requireAuthContext } from '../middleware/authenticate.js';
import type { NoteService } from '../services/note.service.js';
import type { NoteListResponse, NoteResponse } from '../types/api.js';
import {
  parseCreateNoteInput,
  parseNoteId,
  parseUpdateNoteInput,
} from '../validators/note.validator.js';

function getNoteId(request: Request): string {
  return parseNoteId(request.params.id);
}

export function createCreateNoteController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const input = parseCreateNoteInput(request.body as unknown);
    const note = await service.create(userId, input);
    const body: NoteResponse = { note };

    response.status(201).json(body);
  };
}

export function createListNotesController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const notes = await service.list(userId);
    const body: NoteListResponse = { notes };

    response.status(200).json(body);
  };
}

export function createGetNoteController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const note = await service.get(userId, getNoteId(request));
    const body: NoteResponse = { note };

    response.status(200).json(body);
  };
}

export function createUpdateNoteController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const noteId = getNoteId(request);
    const input = parseUpdateNoteInput(request.body as unknown);
    const note = await service.update(userId, noteId, input);
    const body: NoteResponse = { note };

    response.status(200).json(body);
  };
}

export function createDeleteNoteController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    await service.remove(userId, getNoteId(request));

    response.status(204).end();
  };
}
