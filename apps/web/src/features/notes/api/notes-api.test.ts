import { apiClient } from '../../../lib/api/client';
import {
  createNote,
  deleteNote,
  exportNotes,
  getNote,
  importNotes,
  listNotes,
  setNoteTags,
  updateNote,
} from './notes-api';
import type {
  CreateNoteInput,
  NotesExportDocument,
  TiptapDocument,
} from '../types';

jest.mock('../../../lib/api/client', () => ({
  apiClient: {
    delete: jest.fn(),
    get: jest.fn(),
    patch: jest.fn(),
    post: jest.fn(),
    put: jest.fn(),
  },
}));

const apiClientMock = jest.mocked(apiClient);
const content: TiptapDocument = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }],
};

describe('notes API', () => {
  beforeEach(() => {
    apiClientMock.delete.mockReset();
    apiClientMock.get.mockReset();
    apiClientMock.patch.mockReset();
    apiClientMock.post.mockReset();
    apiClientMock.put.mockReset();
  });

  it('lists notes with optional filters and an abort signal', async () => {
    const controller = new AbortController();
    const query = {
      search: 'roadmap',
      tagId: 'tag-1',
      isPinned: true,
      isArchived: false,
    };
    apiClientMock.get.mockResolvedValue({ notes: [] });

    await expect(listNotes(query, controller.signal)).resolves.toEqual({ notes: [] });
    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/notes', {
      query,
      signal: controller.signal,
    });
  });

  it('lists notes without filters by default', async () => {
    apiClientMock.get.mockResolvedValue({ notes: [] });

    await listNotes();

    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/notes', {
      query: {},
      signal: undefined,
    });
  });

  it('gets a single note with an encoded identifier', async () => {
    apiClientMock.get.mockResolvedValue({ note: { id: 'note-1' } });

    await getNote('note/1');

    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/notes/note%2F1', {
      signal: undefined,
    });
  });

  it('creates and updates notes with title and content payloads', async () => {
    const createInput: CreateNoteInput = { title: 'New note', content };
    apiClientMock.post.mockResolvedValue({ note: { id: 'note-1' } });
    apiClientMock.patch.mockResolvedValue({ note: { id: 'note-1' } });

    await createNote(createInput);
    await updateNote('note-1', {
      title: 'Updated note',
      content,
      isPinned: true,
      isArchived: false,
    });

    expect(apiClientMock.post).toHaveBeenCalledWith('/v1/notes', createInput);
    expect(apiClientMock.patch).toHaveBeenCalledWith('/v1/notes/note-1', {
      title: 'Updated note',
      content,
      isPinned: true,
      isArchived: false,
    });
  });

  it('replaces note tags with a PUT request', async () => {
    apiClientMock.put.mockResolvedValue({ note: { id: 'note-1', tags: [] } });

    await setNoteTags('note/1', ['tag-1', 'tag-2']);

    expect(apiClientMock.put).toHaveBeenCalledWith('/v1/notes/note%2F1/tags', {
      tagIds: ['tag-1', 'tag-2'],
    });
  });

  it('deletes a note by identifier', async () => {
    apiClientMock.delete.mockResolvedValue(undefined);

    await deleteNote('note-1');

    expect(apiClientMock.delete).toHaveBeenCalledWith('/v1/notes/note-1');
  });

  it('exports notes with an optional abort signal', async () => {
    const controller = new AbortController();
    const document: NotesExportDocument = {
      format: 'notes-app-export',
      version: 1,
      exportedAt: '2026-12-15T09:00:00.000Z',
      notes: [],
    };
    apiClientMock.get.mockResolvedValue(document);

    await expect(exportNotes(controller.signal)).resolves.toEqual(document);
    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/notes/export', {
      signal: controller.signal,
    });
  });

  it('imports a notes export document', async () => {
    const document: NotesExportDocument = {
      format: 'notes-app-export',
      version: 1,
      exportedAt: '2026-12-15T09:00:00.000Z',
      notes: [],
    };
    const response = {
      summary: { notesImported: 2, tagsCreated: 1, tagsReused: 0 },
    };
    apiClientMock.post.mockResolvedValue(response);

    await expect(importNotes(document)).resolves.toEqual(response);
    expect(apiClientMock.post).toHaveBeenCalledWith('/v1/notes/import', document);
  });
});
