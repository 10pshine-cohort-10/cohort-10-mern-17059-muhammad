import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import {
  createNote,
  deleteNote,
  getNote,
  setNoteTags,
  updateNote,
} from '../features/notes/api/notes-api';
import type { NoteDto } from '../features/notes/types';
import { listTags } from '../features/tags/api/tags-api';
import type { TagDto } from '../features/tags/types';
import { NoteEditorPage } from './NoteEditorPage';

jest.mock('../components/AppHeader', () => ({
  AppHeader: () => <header>Notes App</header>,
}));

jest.mock('../features/notes/api/notes-api', () => ({
  createNote: jest.fn(),
  deleteNote: jest.fn(),
  getNote: jest.fn(),
  listNotes: jest.fn(),
  setNoteTags: jest.fn(),
  updateNote: jest.fn(),
}));

jest.mock('../features/tags/api/tags-api', () => ({
  createTag: jest.fn(),
  deleteTag: jest.fn(),
  listTags: jest.fn(),
  renameTag: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const createNoteMock = jest.mocked(createNote);
const deleteNoteMock = jest.mocked(deleteNote);
const getNoteMock = jest.mocked(getNote);
const setNoteTagsMock = jest.mocked(setNoteTags);
const updateNoteMock = jest.mocked(updateNote);
const listTagsMock = jest.mocked(listTags);
const toastSuccessMock = jest.mocked(toast.success);

function createNoteFixture(overrides: Partial<NoteDto> = {}): NoteDto {
  return {
    id: 'note-1',
    title: 'Original title',
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Original content' }],
        },
      ],
    },
    isPinned: false,
    isArchived: false,
    createdAt: '2026-12-15T09:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

function createTagFixture(overrides: Partial<TagDto> = {}): TagDto {
  return {
    id: 'tag-1',
    name: 'Work',
    createdAt: '2026-12-15T08:00:00.000Z',
    ...overrides,
  };
}

function renderNewNote() {
  render(
    <MemoryRouter initialEntries={['/notes/new']}>
      <Routes>
        <Route path="/notes/new" element={<NoteEditorPage />} />
        <Route path="/notes/:noteId" element={<div>Saved note destination</div>} />
        <Route path="/notes" element={<div>Notes destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

function renderEditNote(noteId: string) {
  render(
    <MemoryRouter initialEntries={[`/notes/${noteId}`]}>
      <Routes>
        <Route path="/notes/:noteId" element={<NoteEditorPage />} />
        <Route path="/notes" element={<div>Notes destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('NoteEditorPage', () => {
  beforeEach(() => {
    createNoteMock.mockReset();
    deleteNoteMock.mockReset();
    getNoteMock.mockReset();
    setNoteTagsMock.mockReset();
    updateNoteMock.mockReset();
    listTagsMock.mockReset();
    listTagsMock.mockResolvedValue({ tags: [] });
    toastSuccessMock.mockReset();
  });

  it('validates the title before creating a note', async () => {
    const user = userEvent.setup();
    renderNewNote();

    expect(screen.getByRole('heading', { name: 'New note' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create note' }));

    expect(screen.getByText('Title is required.')).toBeInTheDocument();
    expect(createNoteMock).not.toHaveBeenCalled();
  });

  it('creates a note with Tiptap JSON content and navigates to it', async () => {
    const user = userEvent.setup();
    const createdNote = createNoteFixture({ id: 'note-9', title: 'Meeting notes' });
    createNoteMock.mockResolvedValue({ note: createdNote });
    renderNewNote();

    await user.type(screen.getByLabelText('Title'), '  Meeting notes ');
    const editor = await screen.findByRole('textbox', { name: 'Note content' });
    await user.click(editor);
    await user.type(editor, 'Discuss the roadmap.');
    await user.click(screen.getByRole('button', { name: 'Create note' }));

    expect(await screen.findByText('Saved note destination')).toBeInTheDocument();
    expect(createNoteMock).toHaveBeenCalledTimes(1);

    const payload = createNoteMock.mock.calls[0][0];
    expect(payload.title).toBe('Meeting notes');
    expect(payload.content.type).toBe('doc');
    expect(JSON.stringify(payload.content)).toContain('Discuss the roadmap.');
    expect(toastSuccessMock).toHaveBeenCalledWith('Note created.');
  });

  it('loads a note, enables saving after changes, and saves title and content', async () => {
    const user = userEvent.setup();
    const note = createNoteFixture();
    const updatedNote = createNoteFixture({
      title: 'Updated title',
      updatedAt: '2026-12-15T11:00:00.000Z',
    });
    getNoteMock.mockResolvedValue({ note });
    updateNoteMock.mockResolvedValue({ note: updatedNote });

    renderEditNote(note.id);

    expect(screen.getByText('Loading note…')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Edit note' })).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveValue('Original title');
    expect(await screen.findByText('Original content')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();

    const titleInput = screen.getByLabelText('Title');
    await user.clear(titleInput);
    await user.type(titleInput, 'Updated title');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(updateNoteMock).toHaveBeenCalledTimes(1);
    });

    expect(updateNoteMock.mock.calls[0][0]).toBe('note-1');
    const payload = updateNoteMock.mock.calls[0][1];
    expect(payload.title).toBe('Updated title');
    expect(payload.content?.type).toBe('doc');
    expect(JSON.stringify(payload.content)).toContain('Original content');
    expect(toastSuccessMock).toHaveBeenCalledWith('Changes saved.');
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
  });

  it('shows a load error with retry and back actions', async () => {
    getNoteMock.mockRejectedValue(
      new ApiError(404, 'NOT_FOUND', 'The requested resource was not found.'),
    );

    renderEditNote('missing-note');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This note could not be found. It may have been deleted.',
    );
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to notes' })).toHaveAttribute(
      'href',
      '/notes',
    );
  });

  it('assigns and removes tags on an existing note', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    const personal = createTagFixture({ id: 'tag-2', name: 'Personal' });
    const note = createNoteFixture({
      tags: [{ id: work.id, name: work.name }],
    });
    const withPersonal = createNoteFixture({
      tags: [
        { id: work.id, name: work.name },
        { id: personal.id, name: personal.name },
      ],
      updatedAt: '2026-12-15T11:00:00.000Z',
    });
    const withoutWork = createNoteFixture({
      tags: [{ id: personal.id, name: personal.name }],
      updatedAt: '2026-12-15T12:00:00.000Z',
    });
    listTagsMock.mockResolvedValue({ tags: [work, personal] });
    getNoteMock.mockResolvedValue({ note });
    setNoteTagsMock
      .mockResolvedValueOnce({ note: withPersonal })
      .mockResolvedValueOnce({ note: withoutWork });

    renderEditNote(note.id);
    await screen.findByRole('heading', { name: 'Edit note' });

    const removeWorkButton = await screen.findByRole('button', {
      name: 'Remove tag Work',
    });
    expect(removeWorkButton).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: 'Add tag Personal' }),
    ).toHaveAttribute('aria-pressed', 'false');

    await user.click(screen.getByRole('button', { name: 'Add tag Personal' }));

    await waitFor(() => {
      expect(setNoteTagsMock).toHaveBeenCalledWith('note-1', ['tag-1', 'tag-2']);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Tag "Personal" added.');
    expect(
      await screen.findByRole('button', { name: 'Remove tag Personal' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: 'Remove tag Work' }));

    await waitFor(() => {
      expect(setNoteTagsMock).toHaveBeenLastCalledWith('note-1', ['tag-2']);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Tag "Work" removed.');
    expect(
      await screen.findByRole('button', { name: 'Add tag Work' }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('button', { name: 'Remove tag Personal' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(updateNoteMock).not.toHaveBeenCalled();
  });

  it('shows a tag assignment error and keeps the previous selection', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    const personal = createTagFixture({ id: 'tag-2', name: 'Personal' });
    const note = createNoteFixture({
      tags: [{ id: work.id, name: work.name }],
    });
    listTagsMock.mockResolvedValue({ tags: [work, personal] });
    getNoteMock.mockResolvedValue({ note });
    setNoteTagsMock.mockRejectedValue(
      new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
    );

    renderEditNote(note.id);
    await screen.findByRole('heading', { name: 'Edit note' });
    await screen.findByRole('button', { name: 'Add tag Personal' });

    await user.click(screen.getByRole('button', { name: 'Add tag Personal' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    );
    expect(
      screen.getByRole('button', { name: 'Add tag Personal' }),
    ).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('button', { name: 'Remove tag Work' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  it('retries loading tags in the editor tag picker', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    const note = createNoteFixture();
    listTagsMock
      .mockRejectedValueOnce(
        new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
      )
      .mockResolvedValueOnce({ tags: [work] });
    getNoteMock.mockResolvedValue({ note });

    renderEditNote(note.id);
    await screen.findByRole('heading', { name: 'Edit note' });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    );

    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(
      await screen.findByRole('button', { name: 'Add tag Work' }),
    ).toBeInTheDocument();
    expect(listTagsMock).toHaveBeenCalledTimes(2);
  });

  it('confirms before deleting a note from the editor', async () => {
    const user = userEvent.setup();
    getNoteMock.mockResolvedValue({ note: createNoteFixture() });
    deleteNoteMock.mockResolvedValue(undefined);

    renderEditNote('note-1');
    await screen.findByRole('heading', { name: 'Edit note' });

    await user.click(screen.getByRole('button', { name: 'Delete note' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Original title/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete note' }));

    expect(await screen.findByText('Notes destination')).toBeInTheDocument();
    expect(deleteNoteMock).toHaveBeenCalledWith('note-1');
    expect(toastSuccessMock).toHaveBeenCalledWith('Note deleted.');
  });
});
