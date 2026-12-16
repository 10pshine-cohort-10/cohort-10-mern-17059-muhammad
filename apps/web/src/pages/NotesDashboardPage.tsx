import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { deleteNote, listNotes } from '../features/notes/api/notes-api';
import { NoteCard } from '../features/notes/components/NoteCard';
import type { NoteDto } from '../features/notes/types';
import { getNoteErrorMessage } from '../features/notes/utils/note-errors';

type NotesLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; notes: NoteDto[] };

export function NotesDashboardPage() {
  const [loadState, setLoadState] = useState<NotesLoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [pendingDelete, setPendingDelete] = useState<NoteDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ status: 'loading' });

    void listNotes(controller.signal)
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
  }, [attempt]);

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

          <Link
            to="/notes/new"
            className="inline-flex w-fit items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            New note
          </Link>
        </div>

        <section aria-label="Notes list" className="mt-8">
          {loadState.status === 'loading' && (
            <div role="status" className="space-y-4">
              <p className="text-sm font-medium text-slate-700">Loading notes…</p>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((item) => (
                  <div
                    key={item}
                    aria-hidden="true"
                    className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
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

          {loadState.status === 'ready' && loadState.notes.length === 0 && (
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
              </p>
              <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {loadState.notes.map((note) => (
                  <li key={note.id}>
                    <NoteCard
                      note={note}
                      onDelete={(noteToDelete) => {
                        setDeleteError(null);
                        setPendingDelete(noteToDelete);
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
