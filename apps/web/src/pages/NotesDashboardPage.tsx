import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { deleteNote, listNotes, updateNote } from '../features/notes/api/notes-api';
import { NoteCard, type NoteCardAction } from '../features/notes/components/NoteCard';
import { NoteFilters } from '../features/notes/components/NoteFilters';
import { NotesTransferControls } from '../features/notes/components/NotesTransferControls';
import type { NoteDto } from '../features/notes/types';
import { getNoteErrorMessage } from '../features/notes/utils/note-errors';
import {
  buildNoteListQuery,
  hasActiveNoteFilters,
  matchesNotePropertyFilters,
  sortNotesByRecentActivity,
  type ArchiveFilter,
  type PinnedFilter,
} from '../features/notes/utils/note-filters';
import { TagManager } from '../features/tags/components/TagManager';
import { useTags } from '../features/tags/hooks/use-tags';
import type { TagDto } from '../features/tags/types';

type NotesLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; notes: NoteDto[] };

export function NotesDashboardPage() {
  const tags = useTags();
  const [loadState, setLoadState] = useState<NotesLoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [tagId, setTagId] = useState('');
  const [pinned, setPinned] = useState<PinnedFilter>('any');
  const [archive, setArchive] = useState<ArchiveFilter>('active');
  const [tagManagerOpen, setTagManagerOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NoteDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busyActions, setBusyActions] = useState<Record<string, NoteCardAction>>({});

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setSearchTerm(searchInput.trim());
    }, 300);

    return () => {
      window.clearTimeout(timeout);
    };
  }, [searchInput]);

  const query = useMemo(
    () =>
      buildNoteListQuery({
        search: searchTerm,
        tagId,
        pinned,
        archive,
      }),
    [archive, pinned, searchTerm, tagId],
  );

  const queryRef = useRef(query);
  queryRef.current = query;

  const hasActiveFilters = hasActiveNoteFilters({
    search: searchInput,
    tagId,
    pinned,
    archive,
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ status: 'loading' });

    void listNotes(query, controller.signal)
      .then(({ notes }) => {
        if (!controller.signal.aborted) {
          setLoadState({ status: 'ready', notes });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) {
          return;
        }

        setLoadState({
          status: 'error',
          message: getNoteErrorMessage(
            error,
            'Unable to load your notes. Please try again.',
          ),
        });
      });

    return () => {
      controller.abort();
    };
  }, [attempt, query]);

  function handleClearFilters(): void {
    setSearchInput('');
    setSearchTerm('');
    setTagId('');
    setPinned('any');
    setArchive('active');
  }

  function applyUpdatedNote(updated: NoteDto): void {
    setLoadState((current) => {
      if (current.status !== 'ready') {
        return current;
      }

      if (!matchesNotePropertyFilters(updated, queryRef.current)) {
        return {
          status: 'ready',
          notes: current.notes.filter((note) => note.id !== updated.id),
        };
      }

      return {
        status: 'ready',
        notes: sortNotesByRecentActivity(
          current.notes.map((note) => (note.id === updated.id ? updated : note)),
        ),
      };
    });
  }

  async function handleTogglePin(note: NoteDto): Promise<void> {
    if (busyActions[note.id] !== undefined) {
      return;
    }

    setBusyActions((current) => ({ ...current, [note.id]: 'pin' }));

    try {
      const { note: updated } = await updateNote(note.id, {
        isPinned: !note.isPinned,
      });
      applyUpdatedNote(updated);
      toast.success(updated.isPinned ? 'Note pinned.' : 'Note unpinned.');
    } catch (error) {
      toast.error(
        getNoteErrorMessage(error, 'Unable to update the note. Please try again.'),
      );
    } finally {
      setBusyActions((current) => {
        const next = { ...current };
        delete next[note.id];
        return next;
      });
    }
  }

  async function handleToggleArchive(note: NoteDto): Promise<void> {
    if (busyActions[note.id] !== undefined) {
      return;
    }

    setBusyActions((current) => ({ ...current, [note.id]: 'archive' }));

    try {
      const { note: updated } = await updateNote(note.id, {
        isArchived: !note.isArchived,
      });
      applyUpdatedNote(updated);
      toast.success(updated.isArchived ? 'Note archived.' : 'Note restored.');
    } catch (error) {
      toast.error(
        getNoteErrorMessage(error, 'Unable to update the note. Please try again.'),
      );
    } finally {
      setBusyActions((current) => {
        const next = { ...current };
        delete next[note.id];
        return next;
      });
    }
  }

  async function handleConfirmDelete(): Promise<void> {
    if (pendingDelete === null) {
      return;
    }

    const noteToDelete = pendingDelete;
    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteNote(noteToDelete.id);
      setLoadState((current) =>
        current.status === 'ready'
          ? {
              status: 'ready',
              notes: current.notes.filter((note) => note.id !== noteToDelete.id),
            }
          : current,
      );
      setPendingDelete(null);
      toast.success('Note deleted.');
    } catch (error) {
      setDeleteError(
        getNoteErrorMessage(error, 'Unable to delete the note. Please try again.'),
      );
    } finally {
      setDeleting(false);
    }
  }

  function handleTagRenamed(updatedTag: TagDto): void {
    setLoadState((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            notes: current.notes.map((note) => ({
              ...note,
              tags: note.tags.map((tag) =>
                tag.id === updatedTag.id
                  ? { id: updatedTag.id, name: updatedTag.name }
                  : tag,
              ),
            })),
          }
        : current,
    );
  }

  function handleTagDeleted(deletedTagId: string): void {
    if (tagId === deletedTagId) {
      setTagId('');
    }

    setLoadState((current) =>
      current.status === 'ready'
        ? {
            status: 'ready',
            notes: current.notes.map((note) => ({
              ...note,
              tags: note.tags.filter((tag) => tag.id !== deletedTagId),
            })),
          }
        : current,
    );
  }

  const availableTags = tags.state.status === 'ready' ? tags.state.tags : [];

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-sky-700">
              Notes
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              Your notes
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Capture ideas and keep them organized in one private workspace.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <NotesTransferControls
              onImported={() => {
                setAttempt((current) => current + 1);
                tags.reload();
              }}
            />
            <button
              type="button"
              aria-expanded={tagManagerOpen}
              aria-controls="tag-manager-panel"
              onClick={() => {
                setTagManagerOpen((current) => !current);
              }}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
            >
              {tagManagerOpen ? 'Hide tag manager' : 'Manage tags'}
            </button>
            <Link
              to="/notes/new"
              className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
            >
              New note
            </Link>
          </div>
        </div>

        <NoteFilters
          search={searchInput}
          onSearchChange={setSearchInput}
          archive={archive}
          onArchiveChange={setArchive}
          pinned={pinned}
          onPinnedChange={setPinned}
          tagId={tagId}
          onTagChange={setTagId}
          tags={availableTags}
          tagsLoading={tags.state.status === 'loading'}
          hasActiveFilters={hasActiveFilters}
          onClear={handleClearFilters}
        />

        {tags.state.status === 'error' && !tagManagerOpen && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
          >
            <span>{tags.state.message}</span>
            <button
              type="button"
              onClick={tags.reload}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-medium text-amber-900 transition hover:bg-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40"
            >
              Retry tags
            </button>
          </div>
        )}

        {tagManagerOpen && (
          <div id="tag-manager-panel">
            <TagManager
              state={tags.state}
              onCreate={tags.create}
              onRename={tags.rename}
              onDelete={tags.remove}
              onRetry={tags.reload}
              onTagRenamed={handleTagRenamed}
              onTagDeleted={handleTagDeleted}
            />
          </div>
        )}

        <section aria-label="Notes list" className="mt-8">
          {loadState.status === 'loading' && (
            <div role="status" className="space-y-4">
              <p className="text-sm font-medium text-slate-700">Loading notes…</p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    aria-hidden="true"
                    className="h-60 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
                  />
                ))}
              </div>
            </div>
          )}

          {loadState.status === 'error' && (
            <div className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
              <div role="alert" className="text-sm leading-6 text-rose-800">
                <h2 className="text-lg font-semibold text-slate-900">
                  Unable to load notes
                </h2>
                <p className="mt-2">{loadState.message}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAttempt((current) => current + 1);
                }}
                className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Try again
              </button>
            </div>
          )}

          {loadState.status === 'ready' && loadState.notes.length === 0 && hasActiveFilters && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">No matching notes</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                Try adjusting your search or filters to find what you are looking for.
              </p>
              <button
                type="button"
                onClick={handleClearFilters}
                className="mt-6 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Clear all filters
              </button>
            </div>
          )}

          {loadState.status === 'ready' && loadState.notes.length === 0 && !hasActiveFilters && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
              <div
                aria-hidden="true"
                className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sky-50 text-sky-700"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="h-6 w-6"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 5v14m-7-7h14"
                  />
                </svg>
              </div>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                No notes yet
              </h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
                Create your first note to start capturing ideas, meeting notes, and
                reminders.
              </p>
              <Link
                to="/notes/new"
                className="mt-6 inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Create your first note
              </Link>
            </div>
          )}

          {loadState.status === 'ready' && loadState.notes.length > 0 && (
            <>
              <p className="mb-4 text-sm text-slate-600" role="status" aria-live="polite">
                {loadState.notes.length}{' '}
                {loadState.notes.length === 1 ? 'note' : 'notes'}
                {hasActiveFilters ? ' match the current filters' : ''}
              </p>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {loadState.notes.map((note) => (
                  <li key={note.id}>
                    <NoteCard
                      note={note}
                      pendingAction={busyActions[note.id] ?? null}
                      onDelete={(noteToDelete) => {
                        setDeleteError(null);
                        setPendingDelete(noteToDelete);
                      }}
                      onTogglePin={(noteToPin) => {
                        void handleTogglePin(noteToPin);
                      }}
                      onToggleArchive={(noteToArchive) => {
                        void handleToggleArchive(noteToArchive);
                      }}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </main>

      {pendingDelete !== null && (
        <ConfirmDialog
          title="Delete note?"
          description={`This will permanently delete "${pendingDelete.title}" and its content. This action cannot be undone.`}
          confirmLabel="Delete note"
          loadingLabel="Deleting…"
          loading={deleting}
          error={deleteError}
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
          onConfirm={() => {
            void handleConfirmDelete();
          }}
        />
      )}
    </div>
  );
}
