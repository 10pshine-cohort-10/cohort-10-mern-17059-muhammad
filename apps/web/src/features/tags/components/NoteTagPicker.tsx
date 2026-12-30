import { useState } from 'react';
import { toast } from 'sonner';
import { setNoteTags } from '../../notes/api/notes-api';
import type { NoteDto } from '../../notes/types';
import { getNoteErrorMessage } from '../../notes/utils/note-errors';
import { useTags } from '../hooks/use-tags';
import type { TagDto } from '../types';

interface NoteTagPickerProps {
  note: NoteDto;
  onTagsUpdated: (note: NoteDto) => void;
}

export function NoteTagPicker({ note, onTagsUpdated }: NoteTagPickerProps) {
  const tags = useTags();
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(() =>
    note.tags.map((tag) => tag.id),
  );
  const [pendingTagId, setPendingTagId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle(tag: TagDto): Promise<void> {
    if (pendingTagId !== null) {
      return;
    }

    const isSelected = selectedTagIds.includes(tag.id);
    const nextTagIds = isSelected
      ? selectedTagIds.filter((tagId) => tagId !== tag.id)
      : [...selectedTagIds, tag.id];

    setPendingTagId(tag.id);
    setError(null);

    try {
      const response = await setNoteTags(note.id, nextTagIds);
      setSelectedTagIds(response.note.tags.map((updatedTag) => updatedTag.id));
      onTagsUpdated(response.note);
      toast.success(isSelected ? `Tag "${tag.name}" removed.` : `Tag "${tag.name}" added.`);
    } catch (caught: unknown) {
      setError(
        getNoteErrorMessage(
          caught,
          'Unable to update the note tags. Please try again.',
        ),
      );
    } finally {
      setPendingTagId(null);
    }
  }

  return (
    <section aria-labelledby="note-tags-heading">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="note-tags-heading" className="text-sm font-medium text-slate-800">
          Tags
        </h2>
        <span role="status" aria-live="polite" className="text-xs text-slate-500">
          {pendingTagId !== null ? 'Saving tags…' : 'Tag changes save immediately.'}
        </span>
      </div>

      {tags.state.status === 'loading' && (
        <p role="status" className="mt-2 text-sm text-slate-600">
          Loading tags…
        </p>
      )}

      {tags.state.status === 'error' && (
        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-3">
          <p role="alert" className="text-sm leading-6 text-rose-800">
            {tags.state.message}
          </p>
          <button
            type="button"
            onClick={tags.reload}
            className="mt-2 rounded-lg bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Retry
          </button>
        </div>
      )}

      {tags.state.status === 'ready' && tags.state.tags.length === 0 && (
        <p className="mt-2 text-sm leading-6 text-slate-600">
          No tags available yet. Create tags from the dashboard to organize this note.
        </p>
      )}

      {tags.state.status === 'ready' && tags.state.tags.length > 0 && (
        <div
          role="group"
          aria-label="Note tags"
          aria-busy={pendingTagId !== null}
          className="mt-2 flex flex-wrap gap-2"
        >
          {tags.state.tags.map((tag) => {
            const isSelected = selectedTagIds.includes(tag.id);

            return (
              <button
                key={tag.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${isSelected ? 'Remove' : 'Add'} tag ${tag.name}`}
                disabled={pendingTagId !== null}
                onClick={() => {
                  void handleToggle(tag);
                }}
                className={`rounded-full border px-3 py-1.5 text-sm font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-60 ${
                  isSelected
                    ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {tag.name}
              </button>
            );
          })}
        </div>
      )}

      {error !== null && (
        <p role="alert" className="mt-2 text-sm leading-6 text-rose-700">
          {error}
        </p>
      )}
    </section>
  );
}
