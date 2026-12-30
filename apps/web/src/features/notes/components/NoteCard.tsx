import { Link } from 'react-router-dom';
import type { NoteDto } from '../types';
import { createNotePreview } from '../utils/note-content';
import { formatNoteTimestamp } from '../utils/note-format';

export type NoteCardAction = 'pin' | 'archive';

interface NoteCardProps {
  note: NoteDto;
  pendingAction?: NoteCardAction | null;
  onDelete: (note: NoteDto) => void;
  onToggleArchive: (note: NoteDto) => void;
  onTogglePin: (note: NoteDto) => void;
}

const actionButtonClassName =
  'rounded-lg px-2.5 py-1.5 text-xs font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50';

export function NoteCard({
  note,
  pendingAction = null,
  onDelete,
  onToggleArchive,
  onTogglePin,
}: NoteCardProps) {
  const preview = createNotePreview(note.content);
  const isBusy = pendingAction !== null;

  return (
    <article
      aria-busy={isBusy}
      className={`flex h-full flex-col rounded-2xl border bg-white p-5 shadow-sm transition hover:shadow-md ${
        note.isPinned
          ? 'border-amber-200 hover:border-amber-300'
          : 'border-slate-200 hover:border-sky-200'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-lg font-semibold leading-6 text-slate-900">
          <Link
            to={`/notes/${note.id}`}
            className="rounded-sm hover:text-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            {note.title}
          </Link>
        </h2>

        {(note.isPinned || note.isArchived) && (
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {note.isPinned && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                Pinned
              </span>
            )}
            {note.isArchived && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                Archived
              </span>
            )}
          </div>
        )}
      </div>

      <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">{preview}</p>

      {note.tags.length > 0 && (
        <ul
          aria-label={`Tags on ${note.title}`}
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {note.tags.map((tag) => (
            <li
              key={tag.id}
              className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800"
            >
              {tag.name}
            </li>
          ))}
        </ul>
      )}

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

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        <Link
          to={`/notes/${note.id}`}
          className="rounded-sm text-sm font-semibold text-sky-700 hover:text-sky-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
        >
          Open note<span className="sr-only">: {note.title}</span>
        </Link>

        <div className="ml-auto flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onTogglePin(note);
            }}
            disabled={isBusy}
            aria-label={`${note.isPinned ? 'Unpin' : 'Pin'} note ${note.title}`}
            className={`${actionButtonClassName} text-amber-800 hover:bg-amber-50`}
          >
            {pendingAction === 'pin' ? 'Saving…' : note.isPinned ? 'Unpin' : 'Pin'}
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleArchive(note);
            }}
            disabled={isBusy}
            aria-label={`${note.isArchived ? 'Restore' : 'Archive'} note ${note.title}`}
            className={`${actionButtonClassName} text-slate-700 hover:bg-slate-100`}
          >
            {pendingAction === 'archive'
              ? 'Saving…'
              : note.isArchived
                ? 'Restore'
                : 'Archive'}
          </button>
          <button
            type="button"
            onClick={() => {
              onDelete(note);
            }}
            disabled={isBusy}
            aria-label={`Delete note ${note.title}`}
            className={`${actionButtonClassName} text-rose-700 hover:bg-rose-50`}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
