import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { ApiError } from '../lib/api';
import {
  deleteNote,
  importNotes,
  listNotes,
  updateNote,
} from '../features/notes/api/notes-api';
import type { NoteDto } from '../features/notes/types';
import {
  createTag,
  deleteTag,
  listTags,
  renameTag,
} from '../features/tags/api/tags-api';
import type { TagDto } from '../features/tags/types';
import { NotesDashboardPage } from './NotesDashboardPage';

jest.mock('../components/AppHeader', () => ({
  AppHeader: () => <header>Notes App</header>,
}));

jest.mock('../features/notes/api/notes-api', () => ({
  createNote: jest.fn(),
  deleteNote: jest.fn(),
  exportNotes: jest.fn(),
  getNote: jest.fn(),
  importNotes: jest.fn(),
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

const deleteNoteMock = jest.mocked(deleteNote);
const importNotesMock = jest.mocked(importNotes);
const listNotesMock = jest.mocked(listNotes);
const updateNoteMock = jest.mocked(updateNote);
const createTagMock = jest.mocked(createTag);
const deleteTagMock = jest.mocked(deleteTag);
const listTagsMock = jest.mocked(listTags);
const renameTagMock = jest.mocked(renameTag);
const toastErrorMock = jest.mocked(toast.error);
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

function createTagFixture(overrides: Partial<TagDto> = {}): TagDto {
  return {
    id: 'tag-1',
    name: 'Work',
    createdAt: '2026-12-15T08:00:00.000Z',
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
    importNotesMock.mockReset();
    listNotesMock.mockReset();
    listNotesMock.mockResolvedValue({ notes: [] });
    updateNoteMock.mockReset();
    createTagMock.mockReset();
    deleteTagMock.mockReset();
    listTagsMock.mockReset();
    listTagsMock.mockResolvedValue({ tags: [] });
    renameTagMock.mockReset();
    toastErrorMock.mockReset();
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
    expect(listNotesMock).toHaveBeenCalledWith(
      { isArchived: false },
      expect.any(AbortSignal),
    );
  });

  it('shows an empty state with a create action', async () => {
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

  it('shows a tag loading error and retries', async () => {
    const user = userEvent.setup();
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    listTagsMock
      .mockRejectedValueOnce(
        new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
      )
      .mockResolvedValueOnce({ tags: [createTagFixture()] });

    renderDashboard();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to reach the server.',
    );

    await user.click(screen.getByRole('button', { name: 'Retry tags' }));

    await waitFor(() => {
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
    expect(await screen.findByRole('option', { name: 'Work' })).toBeInTheDocument();
    expect(listTagsMock).toHaveBeenCalledTimes(2);
  });

  it('combines search and filters in the notes query', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    listTagsMock.mockResolvedValue({ tags: [work] });
    listNotesMock.mockResolvedValue({
      notes: [
        createNoteFixture({
          tags: [{ id: work.id, name: work.name }],
        }),
      ],
    });

    renderDashboard();
    await screen.findByText('First note');
    expect(await screen.findByRole('option', { name: 'Work' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Search notes'), 'roadmap');
    await waitFor(
      () => {
        expect(listNotesMock).toHaveBeenLastCalledWith(
          { search: 'roadmap', isArchived: false },
          expect.any(AbortSignal),
        );
      },
      { timeout: 2000 },
    );

    await user.selectOptions(screen.getByLabelText('Tag'), 'tag-1');
    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        { search: 'roadmap', tagId: 'tag-1', isArchived: false },
        expect.any(AbortSignal),
      );
    });

    await user.selectOptions(screen.getByLabelText('Pinned'), 'pinned');
    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        {
          search: 'roadmap',
          tagId: 'tag-1',
          isPinned: true,
          isArchived: false,
        },
        expect.any(AbortSignal),
      );
    });

    await user.selectOptions(screen.getByLabelText('Show'), 'archived');
    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        {
          search: 'roadmap',
          tagId: 'tag-1',
          isPinned: true,
          isArchived: true,
        },
        expect.any(AbortSignal),
      );
    });
  });

  it('searches title and content through the API and clears filters', async () => {
    const user = userEvent.setup();
    listNotesMock
      .mockResolvedValueOnce({ notes: [createNoteFixture()] })
      .mockResolvedValueOnce({ notes: [] })
      .mockResolvedValue({ notes: [createNoteFixture()] });

    renderDashboard();
    await screen.findByText('First note');

    await user.type(screen.getByLabelText('Search notes'), 'missing');

    expect(await screen.findByText('No matching notes')).toBeInTheDocument();
    expect(listNotesMock).toHaveBeenLastCalledWith(
      { search: 'missing', isArchived: false },
      expect.any(AbortSignal),
    );

    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));

    await waitFor(() => {
      expect(screen.getByLabelText('Search notes')).toHaveValue('');
    });
    expect(listNotesMock).toHaveBeenLastCalledWith(
      { isArchived: false },
      expect.any(AbortSignal),
    );
    expect(await screen.findByText('First note')).toBeInTheDocument();
  });

  it('pins and unpins notes while keeping the card in sync', async () => {
    const user = userEvent.setup();
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    updateNoteMock
      .mockResolvedValueOnce({
        note: createNoteFixture({
          isPinned: true,
          updatedAt: '2026-12-15T11:00:00.000Z',
        }),
      })
      .mockResolvedValueOnce({
        note: createNoteFixture({
          isPinned: false,
          updatedAt: '2026-12-15T12:00:00.000Z',
        }),
      });

    renderDashboard();
    await screen.findByText('First note');

    await user.click(screen.getByRole('button', { name: 'Pin note First note' }));

    await waitFor(() => {
      expect(updateNoteMock).toHaveBeenCalledWith('note-1', { isPinned: true });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Note pinned.');
    const unpinButton = await screen.findByRole('button', {
      name: 'Unpin note First note',
    });
    expect(within(screen.getByRole('article')).getByText('Pinned')).toBeInTheDocument();

    await user.click(unpinButton);

    await waitFor(() => {
      expect(updateNoteMock).toHaveBeenLastCalledWith('note-1', { isPinned: false });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Note unpinned.');
    expect(
      await screen.findByRole('button', { name: 'Pin note First note' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('article')).queryByText('Pinned'),
    ).not.toBeInTheDocument();
  });

  it('archives and restores notes and updates the visible list', async () => {
    const user = userEvent.setup();
    const activeNote = createNoteFixture();
    const archivedNote = createNoteFixture({
      isArchived: true,
      updatedAt: '2026-12-15T11:00:00.000Z',
    });
    listNotesMock.mockResolvedValueOnce({ notes: [activeNote] });
    updateNoteMock
      .mockResolvedValueOnce({ note: archivedNote })
      .mockResolvedValueOnce({ note: activeNote });

    renderDashboard();
    await screen.findByText('First note');

    await user.click(screen.getByRole('button', { name: 'Archive note First note' }));

    await waitFor(() => {
      expect(updateNoteMock).toHaveBeenCalledWith('note-1', { isArchived: true });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Note archived.');
    await waitFor(() => {
      expect(screen.queryByText('First note')).not.toBeInTheDocument();
    });
    expect(screen.getByText('No notes yet')).toBeInTheDocument();

    listNotesMock.mockResolvedValue({ notes: [archivedNote] });
    await user.selectOptions(screen.getByLabelText('Show'), 'archived');

    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        { isArchived: true },
        expect.any(AbortSignal),
      );
    });

    const restoreButton = await screen.findByRole('button', {
      name: 'Restore note First note',
    });
    expect(within(screen.getByRole('article')).getByText('Archived')).toBeInTheDocument();

    await user.click(restoreButton);

    await waitFor(() => {
      expect(updateNoteMock).toHaveBeenLastCalledWith('note-1', { isArchived: false });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Note restored.');
    await waitFor(() => {
      expect(screen.queryByText('First note')).not.toBeInTheDocument();
    });
  });

  it('reports pin failures and leaves the note unchanged', async () => {
    const user = userEvent.setup();
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    updateNoteMock.mockRejectedValue(
      new ApiError(500, 'INTERNAL_ERROR', 'Internal server error.'),
    );

    renderDashboard();
    await screen.findByText('First note');

    await user.click(screen.getByRole('button', { name: 'Pin note First note' }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        'The server could not complete the request. Please try again shortly.',
      );
    });
    expect(
      screen.getByRole('button', { name: 'Pin note First note' }),
    ).toBeEnabled();
    expect(
      within(screen.getByRole('article')).queryByText('Pinned'),
    ).not.toBeInTheDocument();
  });

  it('displays note tags and manages tags from the dashboard', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    const personal = createTagFixture({ id: 'tag-2', name: 'Personal' });
    const job = createTagFixture({ name: 'Job' });

    listTagsMock.mockResolvedValue({ tags: [work] });
    listNotesMock
      .mockResolvedValueOnce({
        notes: [
          createNoteFixture({
            tags: [{ id: work.id, name: work.name }],
          }),
        ],
      })
      .mockImplementation(async (query = {}) => ({
        notes: [
          createNoteFixture({
            tags:
              query.tagId === 'tag-1'
                ? [{ id: work.id, name: job.name }]
                : [],
          }),
        ],
      }));
    createTagMock.mockResolvedValue({ tag: personal });
    renameTagMock.mockResolvedValue({ tag: job });
    deleteTagMock.mockResolvedValue(undefined);

    renderDashboard();
    await screen.findByText('First note');

    const tagsList = screen.getByRole('list', { name: 'Tags on First note' });
    expect(within(tagsList).getByText('Work')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    expect(
      screen.getByRole('button', { name: 'Rename tag Work' }),
    ).toBeInTheDocument();

    const createInput = screen.getByLabelText('Create a tag');
    await user.type(createInput, '  Personal  ');
    await user.click(screen.getByRole('button', { name: 'Create tag' }));

    await waitFor(() => {
      expect(createTagMock).toHaveBeenCalledWith({ name: 'Personal' });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Tag created.');
    expect(
      await screen.findByRole('button', { name: 'Rename tag Personal' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Personal' })).toBeInTheDocument();
    expect(createInput).toHaveValue('');

    await user.click(screen.getByRole('button', { name: 'Rename tag Work' }));
    const renameInput = screen.getByLabelText('New name for tag Work');
    await user.clear(renameInput);
    await user.type(renameInput, 'Job');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(renameTagMock).toHaveBeenCalledWith('tag-1', { name: 'Job' });
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Tag renamed.');
    expect(
      await screen.findByRole('button', { name: 'Rename tag Job' }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Tags on First note' })).getByText('Job'),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Tag'), 'tag-1');
    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        { tagId: 'tag-1', isArchived: false },
        expect.any(AbortSignal),
      );
    });

    await user.click(screen.getByRole('button', { name: 'Delete tag Job' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Delete tag?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Delete tag' }));

    await waitFor(() => {
      expect(deleteTagMock).toHaveBeenCalledWith('tag-1');
    });
    expect(toastSuccessMock).toHaveBeenCalledWith('Tag deleted.');
    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: 'Rename tag Job' }),
      ).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(
        screen.queryByRole('list', { name: 'Tags on First note' }),
      ).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(listNotesMock).toHaveBeenLastCalledWith(
        { isArchived: false },
        expect.any(AbortSignal),
      );
    });
    expect(screen.getByLabelText('Tag')).toHaveValue('');
  });

  it('shows tag validation and duplicate-name errors in the tag manager', async () => {
    const user = userEvent.setup();
    const work = createTagFixture();
    listTagsMock.mockResolvedValue({ tags: [work] });
    listNotesMock.mockResolvedValue({ notes: [createNoteFixture()] });
    createTagMock.mockRejectedValue(
      new ApiError(409, 'TAG_ALREADY_EXISTS', 'A tag with that name already exists.'),
    );

    renderDashboard();
    await screen.findByText('First note');
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));

    await user.click(screen.getByRole('button', { name: 'Create tag' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tag name is required.',
    );
    expect(createTagMock).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText('Create a tag'), 'Work');
    await user.click(screen.getByRole('button', { name: 'Create tag' }));

    await waitFor(() => {
      expect(createTagMock).toHaveBeenCalledWith({ name: 'Work' });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A tag with that name already exists.',
    );
    expect(screen.getByLabelText('Create a tag')).toHaveValue('Work');
  });

  it('refreshes notes and tags after a successful import', async () => {
    const user = userEvent.setup();
    listNotesMock
      .mockResolvedValueOnce({ notes: [] })
      .mockResolvedValueOnce({
        notes: [createNoteFixture({ title: 'Imported note' })],
      });
    listTagsMock.mockResolvedValue({ tags: [] });
    importNotesMock.mockResolvedValue({
      summary: { notesImported: 1, tagsCreated: 0, tagsReused: 0 },
    });

    renderDashboard();
    expect(await screen.findByText('No notes yet')).toBeInTheDocument();

    const document = {
      format: 'notes-app-export',
      version: 1,
      exportedAt: '2026-12-15T09:00:00.000Z',
      notes: [
        {
          title: 'Imported note',
          content: { type: 'doc', content: [{ type: 'paragraph' }] },
          isPinned: false,
          isArchived: false,
          createdAt: '2026-12-14T08:00:00.000Z',
          updatedAt: '2026-12-15T09:00:00.000Z',
          tags: [],
        },
      ],
    };
    const file = new File([JSON.stringify(document)], 'notes-export.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Choose JSON file to import'), file);
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Import notes' }));

    expect(await screen.findByText('Imported note')).toBeInTheDocument();
    expect(importNotesMock).toHaveBeenCalledWith(document);
    expect(listNotesMock).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(listTagsMock).toHaveBeenCalledTimes(2);
    });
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
