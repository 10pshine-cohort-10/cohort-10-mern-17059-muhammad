import { Link } from 'react-router-dom';
import type { NoteDto } from '../types';
import { createNotePreview } from '../utils/note-content';
import { formatNoteTimestamp } from '../utils/note-format';

interface NoteCardProps {
  note: NoteDto;
  onDelete: (note: NoteDto) => void;
}

export function NoteCard({ note, onDelete }: NoteCardProps) {
  const preview = createNotePreview(note.content);

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-200 hover:shadow-md">
      <h2 className="text-lg font-semibold leading-6 text-slate-900">
        <Link
          to={`/notes/${note.id}`}
          className="rounded-sm hover:text-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          {note.title}
        </Link>
      </h2>

      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{preview}</p>

      <dl className="mt-4 space-y-1 text-xs leading-5 text-slate-500">
        <div>
          <dt className="inline font-medium text-slate-600">Updated </dt>
          <dd className="inline">
            <time dateTime={note.updatedAt}>{formatNoteTimestamp(note.updatedAt)}</time>
          </dd>
        </div>
        <div>
          <dt className="inline font-medium text-slate-600">Created </dt>
          <dd className="inline">
            <time dateTime={note.createdAt}>{formatNoteTimestamp(note.createdAt)}</time>
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <Link
          to={`/notes/${note.id}`}
          className="rounded-sm text-sm font-semibold text-sky-700 hover:text-sky-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          Open note<span className="sr-only">: {note.title}</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            onDelete(note);
          }}
          aria-label={`Delete note ${note.title}`}
          className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          Delete
        </button>
      </div>
    </article>
  );
}
