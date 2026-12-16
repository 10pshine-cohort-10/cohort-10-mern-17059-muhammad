import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import { deleteNote, listNotes } from '../features/notes/api/notes-api';
import type { NoteDto } from '../features/notes/types';
import { NotesDashboardPage } from './NotesDashboardPage';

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

const deleteNoteMock = jest.mocked(deleteNote);
const listNotesMock = jest.mocked(listNotes);
const toastSuccessMock = jest.mocked(toast.success);

function createNoteFixture(overrides: Partial<NoteDto> = {}): NoteDto {
  return {
    id: 'note-1',
    title: 'First note',
    content: {
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Discuss the roadmap.' }],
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

function renderDashboard() {
  render(
    <MemoryRouter initialEntries={['/notes']}>
      <NotesDashboardPage />
    </MemoryRouter>,
  );
}

describe('NotesDashboardPage', () => {
  beforeEach(() => {
    deleteNoteMock.mockReset();
    listNotesMock.mockReset();
    toastSuccessMock.mockReset();
  });

  it('shows a loading state and renders note titles, previews, and timestamps', async () => {
    listNotesMock.mockResolvedValue({
      notes: [
        createNoteFixture(),
        createNoteFixture({
          id: 'note-2',
          title: 'Second note',
          content: {
            type: 'doc',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Second preview' }],
              },
            ],
          },
        }),
      ],
    });

    renderDashboard();

    expect(screen.getByText('Loading notes…')).toBeInTheDocument();
    expect(await screen.findByText('First note')).toBeInTheDocument();
    expect(screen.getByText('Second note')).toBeInTheDocument();
    expect(screen.getByText('Discuss the roadmap.')).toBeInTheDocument();
    expect(screen.getByText('Second preview')).toBeInTheDocument();
    expect(screen.getAllByText(/Updated/)).toHaveLength(2);
    expect(screen.getAllByText(/Created/)).toHaveLength(2);
    expect(screen.getByText('2 notes')).toBeInTheDocument();
  });

  it('shows an empty state with a create action', async () => {
    listNotesMock.mockResolvedValue({ notes: [] });

    renderDashboard();

    expect(await screen.findByText('No notes yet')).toBeInTheDocument();
    const createLink = screen.getByRole('link', { name: 'Create your first note' });
    expect(createLink).toHaveAttribute('href', '/notes/new');
  });

  it('shows an error state and reloads when retrying', async () => {
    const user = userEvent.setup();
    listNotesMock
      .mockRejectedValueOnce(
        new ApiError(
          0,
          'NETWORK_ERROR',
          'Unable to reach the server. Check your connection and try again.',
        ),
      )
      .mockResolvedValueOnce({ notes: [createNoteFixture({ title: 'Recovered note' })] });

    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server. Check your connection and try again.',
    );

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Recovered note')).toBeInTheDocument();
    expect(listNotesMock).toHaveBeenCalledTimes(2);
  });

  it('confirms before deleting and removes the deleted note', async () => {
    const user = userEvent.setup();
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    deleteNoteMock.mockResolvedValue(undefined);

    renderDashboard();
    await screen.findByText('First note');

    await user.click(screen.getByRole('button', { name: 'Delete note First note' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete note?')).toBeInTheDocument();
    expect(within(dialog).getByText(/First note/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(deleteNoteMock).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Delete note First note' }));
    const reopenedDialog = screen.getByRole('dialog');

    await user.click(within(reopenedDialog).getByRole('button', { name: 'Delete note' }));

    await waitFor(() => {
      expect(screen.queryByText('First note')).not.toBeInTheDocument();
    });
    expect(deleteNoteMock).toHaveBeenCalledWith('note-1');
    expect(toastSuccessMock).toHaveBeenCalledWith('Note deleted.');
    expect(await screen.findByText('No notes yet')).toBeInTheDocument();
  });

  it('shows an error inside the delete dialog and keeps the note when deletion fails', async () => {
    const user = userEvent.setup();
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    deleteNoteMock.mockRejectedValue(
      new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
    );

    renderDashboard();
    await screen.findByText('First note');

    await user.click(screen.getByRole('button', { name: 'Delete note First note' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete note' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('First note')).toBeInTheDocument();
    expect(deleteNoteMock).toHaveBeenCalledWith('note-1');
  });
});
