import { apiClient } from '../../../lib/api/client';
import {
  createNote,
  deleteNote,
  getNote,
  listNotes,
  updateNote,
} from './notes-api';
import type { CreateNoteInput, TiptapDocument } from '../types';

jest.mock('../../../lib/api/client', () => ({
  apiClient: {
    delete: jest.fn(),
    get: jest.fn(),
    patch: jest.fn(),
    post: jest.fn(),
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
  });

  it('lists notes with an optional abort signal', async () => {
    const controller = new AbortController();
    apiClientMock.get.mockResolvedValue({ notes: [] });

    await expect(listNotes(controller.signal)).resolves.toEqual({ notes: [] });
    expect(apiClientMock.get).toHaveBeenCalledWith('/v1/notes', {
      signal: controller.signal,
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
    await updateNote('note-1', { title: 'Updated note', content });

    expect(apiClientMock.post).toHaveBeenCalledWith('/v1/notes', createInput);
    expect(apiClientMock.patch).toHaveBeenCalledWith('/v1/notes/note-1', {
      title: 'Updated note',
      content,
    });
  });

  it('deletes a note by identifier', async () => {
    apiClientMock.delete.mockResolvedValue(undefined);

    await deleteNote('note-1');

    expect(apiClientMock.delete).toHaveBeenCalledWith('/v1/notes/note-1');
  });
});
