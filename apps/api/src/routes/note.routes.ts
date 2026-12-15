import { Router } from 'express';
import {
  createCreateNoteController,
  createDeleteNoteController,
  createGetNoteController,
  createListNotesController,
  createUpdateNoteController,
} from '../controllers/note.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { noteService, type NoteService } from '../services/note.service.js';

export interface NoteRouterOptions {
  noteService?: NoteService;
}

export function createNoteRouter(options: NoteRouterOptions = {}): Router {
  const router = Router();
  const service = options.noteService ?? noteService;

  router.use(authenticate);

  router.use((_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.post('/', createCreateNoteController(service));
  router.get('/', createListNotesController(service));
  router.get('/:id', createGetNoteController(service));
  router.patch('/:id', createUpdateNoteController(service));
  router.delete('/:id', createDeleteNoteController(service));

  return router;
}

export const noteRouter = createNoteRouter();
