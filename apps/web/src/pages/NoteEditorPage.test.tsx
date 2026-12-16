import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import {
  createNote,
  deleteNote,
  getNote,
  updateNote,
} from '../features/notes/api/notes-api';
import type { NoteDto } from '../features/notes/types';
import { NoteEditorPage } from './NoteEditorPage';

jest.mock('../components/AppHeader', () => ({
  AppHeader: () => <header>Notes App</header>,
}));

jest.mock('../features/notes/api/notes-api', () => ({
  createNote: jest.fn(),
  deleteNote: jest.fn(),
  getNote: jest.fn(),
  listNotes: jest.fn(),
  updateNote: jest.fn(),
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
const updateNoteMock = jest.mocked(updateNote);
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
    updateNoteMock.mockReset();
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
