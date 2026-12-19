import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { createNote, deleteNote, updateNote } from '../api/notes-api';
import type { NoteDto, TiptapDocument } from '../types';
import { getNoteErrorMessage, getNoteFieldError } from '../utils/note-errors';
import { formatNoteTimestamp } from '../utils/note-format';
import { EMPTY_NOTE_DOCUMENT } from '../utils/note-content';
import { validateNoteTitle } from '../validation';
import { NoteTagPicker } from '../../tags/components/NoteTagPicker';
import { EditorToolbar } from './EditorToolbar';

interface NoteEditorFormProps {
  note?: NoteDto;
}

function readEditorDocument(editor: Editor): TiptapDocument {
  const json = editor.getJSON();

  if (json.type !== 'doc') {
    throw new Error('The editor produced an invalid document.');
  }

  return json as TiptapDocument;
}

export function NoteEditorForm({ note }: NoteEditorFormProps) {
  const isEditing = note !== undefined;
  const navigate = useNavigate();
  const [title, setTitle] = useState(note?.title ?? '');
  const [savedTitle, setSavedTitle] = useState(note?.title ?? '');
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [contentTouched, setContentTouched] = useState(false);
  const [savedAt, setSavedAt] = useState(note?.updatedAt ?? null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: note?.content ?? EMPTY_NOTE_DOCUMENT,
    editorProps: {
      attributes: {
        'aria-label': 'Note content',
        'aria-multiline': 'true',
        class:
          'tiptap min-h-[20rem] w-full px-5 py-4 text-base leading-7 text-slate-800 focus:outline-none',
        role: 'textbox',
      },
    },
    onUpdate: () => {
      setContentTouched(true);
    },
  });

  const isDirty = title.trim() !== savedTitle || contentTouched;
  const statusLabel = saving
    ? 'Saving…'
    : isEditing
      ? isDirty
        ? 'Unsaved changes'
        : 'All changes saved'
      : 'New note';

  function handleTitleChange(value: string): void {
    setTitle(value);
    setTitleError(undefined);
    setSaveError(null);
  }

  function handleTitleBlur(): void {
    if (title.trim().length > 0) {
      setTitleError(validateNoteTitle(title));
    }
  }

  function handleTagsUpdated(updatedNote: NoteDto): void {
    setSavedAt(updatedNote.updatedAt);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setSaveError(null);

    const nextTitleError = validateNoteTitle(title);
    setTitleError(nextTitleError);

    if (nextTitleError !== undefined) {
      return;
    }

    let content: TiptapDocument;

    try {
      content = readEditorDocument(editor);
    } catch {
      setSaveError('The editor content could not be read. Please try again.');
      return;
    }

    const trimmedTitle = title.trim();
    setSaving(true);

    try {
      if (note !== undefined) {
        const response = await updateNote(note.id, { title: trimmedTitle, content });
        setTitle(response.note.title);
        setSavedTitle(response.note.title);
        setSavedAt(response.note.updatedAt);
        setContentTouched(false);
        toast.success('Changes saved.');
      } else {
        const response = await createNote({ title: trimmedTitle, content });
        toast.success('Note created.');
        navigate(`/notes/${response.note.id}`, { replace: true });
      }
    } catch (error) {
      const serverTitleError = getNoteFieldError(error, 'title');

      if (serverTitleError !== undefined) {
        setTitleError(serverTitleError);
      } else {
        setSaveError(
          getNoteErrorMessage(
            error,
            isEditing
              ? 'Unable to save your changes. Please try again.'
              : 'Unable to create the note. Please try again.',
          ),
        );
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteConfirm(): Promise<void> {
    if (note === undefined) {
      return;
    }

    setDeleting(true);
    setDeleteError(null);

    try {
      await deleteNote(note.id);
      setDeleteDialogOpen(false);
      toast.success('Note deleted.');
      navigate('/notes', { replace: true });
    } catch (error) {
      setDeleteError(
        getNoteErrorMessage(error, 'Unable to delete the note. Please try again.'),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to="/notes"
            className="rounded-sm text-sm font-medium text-sky-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            ← Back to notes
          </Link>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
            {isEditing ? 'Edit note' : 'New note'}
          </h1>
          {note !== undefined && savedAt !== null && (
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Created{' '}
              <time dateTime={note.createdAt}>{formatNoteTimestamp(note.createdAt)}</time>
              {' · '}
              Last saved <time dateTime={savedAt}>{formatNoteTimestamp(savedAt)}</time>
            </p>
          )}
        </div>

        {note !== undefined && (
          <button
            type="button"
            onClick={() => {
              setDeleteError(null);
              setDeleteDialogOpen(true);
            }}
            className="w-fit rounded-lg border border-rose-200 bg-white px-3.5 py-2 text-sm font-medium text-rose-700 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
          >
            Delete note
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        {saveError !== null && (
          <div
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm leading-6 text-rose-800"
          >
            {saveError}
          </div>
        )}

        <div>
          <label
            htmlFor="note-title"
            className="block text-sm font-medium text-slate-800"
          >
            Title
          </label>
          <input
            id="note-title"
            name="title"
            type="text"
            value={title}
            onChange={(event) => {
              handleTitleChange(event.target.value);
            }}
            onBlur={handleTitleBlur}
            aria-invalid={titleError !== undefined ? true : undefined}
            aria-describedby={titleError !== undefined ? 'note-title-error' : undefined}
            placeholder="Give this note a title"
            className={`mt-1.5 block w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
              titleError !== undefined
                ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                : 'border-slate-300 focus:border-sky-500 focus:ring-sky-500/20'
            }`}
          />
          {titleError !== undefined && (
            <p id="note-title-error" role="alert" className="mt-1.5 text-sm text-rose-600">
              {titleError}
            </p>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-slate-800">Content</span>
            <span
              role="status"
              aria-live="polite"
              className={`text-xs font-medium ${
                isDirty && isEditing
                  ? 'text-amber-700'
                  : saving
                    ? 'text-slate-500'
                    : 'text-slate-500'
              }`}
            >
              {statusLabel}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm focus-within:border-sky-500 focus-within:ring-2 focus-within:ring-sky-500/20">
            <EditorToolbar editor={editor} />
            <EditorContent editor={editor} />
          </div>
          <p className="mt-1.5 text-xs leading-5 text-slate-500">
            Use the toolbar to format headings, lists, quotes, and code. Changes are saved
            in Tiptap JSON format.
          </p>
        </div>

        {note !== undefined ? (
          <NoteTagPicker note={note} onTagsUpdated={handleTagsUpdated} />
        ) : (
          <section aria-labelledby="new-note-tags-heading">
            <h2 id="new-note-tags-heading" className="text-sm font-medium text-slate-800">
              Tags
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Save this note before adding tags. You can organize it as soon as it is
              created.
            </p>
          </section>
        )}

        <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:justify-end">
          <Link
            to="/notes"
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={saving || (isEditing && !isDirty)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
          >
            {saving && (
              <span
                aria-hidden="true"
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
            )}
            {saving
              ? isEditing
                ? 'Saving…'
                : 'Creating…'
              : isEditing
                ? 'Save changes'
                : 'Create note'}
          </button>
        </div>
      </form>

      {deleteDialogOpen && note !== undefined && (
        <ConfirmDialog
          title="Delete note?"
          description={`This will permanently delete "${note.title}" and its content. This action cannot be undone.`}
          confirmLabel="Delete note"
          loadingLabel="Deleting…"
          loading={deleting}
          error={deleteError}
          onCancel={() => {
            setDeleteDialogOpen(false);
            setDeleteError(null);
          }}
          onConfirm={() => {
            void handleDeleteConfirm();
          }}
        />
      )}
    </div>
  );
}
