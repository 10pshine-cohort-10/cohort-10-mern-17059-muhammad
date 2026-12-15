import type { Request, RequestHandler } from 'express';
import { requireAuthContext } from '../middleware/authenticate.js';
import type { NoteService } from '../services/note.service.js';
import type {
  ImportNotesResponse,
  NoteListResponse,
  NoteResponse,
  NotesExportResponse,
} from '../types/api.js';
import { parseImportNotesInput } from '../validators/import.validator.js';
import {
  parseCreateNoteInput,
  parseNoteId,
  parseNoteListQuery,
  parseNoteTagsInput,
  parseUpdateNoteInput,
} from '../validators/note.validator.js';
import { parseTagId } from '../validators/tag.validator.js';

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
    const query = parseNoteListQuery(request.query as unknown);
    const notes = await service.list(userId, query);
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

export function createSetNoteTagsController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const noteId = getNoteId(request);
    const input = parseNoteTagsInput(request.body as unknown);
    const note = await service.setTags(userId, noteId, input);
    const body: NoteResponse = { note };

    response.status(200).json(body);
  };
}

export function createRemoveNoteTagController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const noteId = getNoteId(request);
    const tagId = parseTagId(request.params.tagId);
    await service.removeTag(userId, noteId, tagId);

    response.status(204).end();
  };
}

export function createExportNotesController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const body: NotesExportResponse = await service.exportNotes(userId);

    response.status(200).json(body);
  };
}

export function createImportNotesController(service: NoteService): RequestHandler {
  return async (request, response) => {
    const { userId } = requireAuthContext(request);
    const input = parseImportNotesInput(request.body as unknown);
    const summary = await service.importNotes(userId, input);
    const body: ImportNotesResponse = { summary };

    response.status(201).json(body);
  };
}
