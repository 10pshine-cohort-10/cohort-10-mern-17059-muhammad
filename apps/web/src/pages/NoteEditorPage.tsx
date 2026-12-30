import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppHeader } from '../components/AppHeader';
import { getNote } from '../features/notes/api/notes-api';
import { NoteEditorForm } from '../features/notes/components/NoteEditorForm';
import type { NoteDto } from '../features/notes/types';
import { getNoteErrorMessage } from '../features/notes/utils/note-errors';

type EditorLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; note: NoteDto | null };

export function NoteEditorPage() {
  const { noteId } = useParams<{ noteId: string }>();
  const [loadState, setLoadState] = useState<EditorLoadState>(() =>
    noteId === undefined ? { status: 'ready', note: null } : { status: 'loading' },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (noteId === undefined) {
      setLoadState({ status: 'ready', note: null });
      return;
    }

    const controller = new AbortController();
    setLoadState({ status: 'loading' });

    void getNote(noteId, controller.signal)
      .then(({ note }) => {
        if (!controller.signal.aborted) {
          setLoadState({ status: 'ready', note });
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
            'Unable to load this note. Please try again.',
          ),
        });
      });

    return () => {
      controller.abort();
    };
  }, [noteId, attempt]);

  return (
    <div className="min-h-screen bg-slate-50">
      <AppHeader />

      <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        {loadState.status === 'loading' && (
          <div role="status" className="flex flex-col items-center gap-4 py-16 text-center">
            <span
              aria-hidden="true"
              className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-sky-600"
            />
            <p className="text-sm font-medium text-slate-700">Loading note…</p>
          </div>
        )}

        {loadState.status === 'error' && (
          <section className="rounded-2xl border border-rose-200 bg-white p-6 shadow-sm">
            <div role="alert" className="text-sm leading-6 text-rose-800">
              <h1 className="text-lg font-semibold text-slate-900">
                Unable to open note
              </h1>
              <p className="mt-2">{loadState.message}</p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => {
                  setAttempt((current) => current + 1);
                }}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
              >
                Try again
              </button>
              <Link
                to="/notes"
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
              >
                Back to notes
              </Link>
            </div>
          </section>
        )}

        {loadState.status === 'ready' && (
          <NoteEditorForm
            key={loadState.note?.id ?? 'new'}
            note={loadState.note ?? undefined}
          />
        )}
      </main>
    </div>
  );
}
