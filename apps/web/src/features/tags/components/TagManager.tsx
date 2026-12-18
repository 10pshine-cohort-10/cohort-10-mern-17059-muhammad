import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import type { TagsLoadState } from '../hooks/use-tags';
import type { CreateTagInput, RenameTagInput, TagDto } from '../types';
import { getTagErrorMessage, getTagFieldError } from '../utils/tag-errors';
import { validateTagName } from '../validation';

interface TagManagerProps {
  state: TagsLoadState;
  onCreate: (input: CreateTagInput) => Promise<TagDto>;
  onDelete: (tagId: string) => Promise<void>;
  onRename: (tagId: string, input: RenameTagInput) => Promise<TagDto>;
  onRetry: () => void;
  onTagCreated?: (tag: TagDto) => void;
  onTagDeleted?: (tagId: string) => void;
  onTagRenamed?: (tag: TagDto) => void;
}

const inputClassName =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20';

const secondaryButtonClassName =
  'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-60';

export function TagManager({
  state,
  onCreate,
  onDelete,
  onRename,
  onRetry,
  onTagCreated,
  onTagDeleted,
  onTagRenamed,
}: TagManagerProps) {
  const createInputId = useId();
  const [newTagName, setNewTagName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<TagDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const busy = creating || renaming || deleting;

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const validationError = validateTagName(newTagName);
    setCreateError(validationError ?? null);

    if (validationError !== undefined) {
      return;
    }

    setCreating(true);

    try {
      const tag = await onCreate({ name: newTagName.trim() });
      setNewTagName('');
      setCreateError(null);
      toast.success('Tag created.');
      onTagCreated?.(tag);
    } catch (error) {
      setCreateError(
        getTagFieldError(error, 'name') ??
          getTagErrorMessage(error, 'Unable to create the tag. Please try again.'),
      );
    } finally {
      setCreating(false);
    }
  }

  function startRename(tag: TagDto): void {
    setEditingTagId(tag.id);
    setEditingName(tag.name);
    setRenameError(null);
  }

  function cancelRename(): void {
    setEditingTagId(null);
    setEditingName('');
    setRenameError(null);
  }

  async function handleRename(
    event: FormEvent<HTMLFormElement>,
    tag: TagDto,
  ): Promise<void> {
    event.preventDefault();
    const validationError = validateTagName(editingName);
    setRenameError(validationError ?? null);

    if (validationError !== undefined) {
      return;
    }

    setRenaming(true);

    try {
      const updated = await onRename(tag.id, { name: editingName.trim() });
      cancelRename();
      toast.success('Tag renamed.');
      onTagRenamed?.(updated);
    } catch (error) {
      setRenameError(
        getTagFieldError(error, 'name') ??
          getTagErrorMessage(error, 'Unable to rename the tag. Please try again.'),
      );
    } finally {
      setRenaming(false);
    }
  }

  async function handleDeleteConfirm(): Promise<void> {
    if (pendingDelete === null) {
      return;
    }

    const tagToDelete = pendingDelete;
    setDeleting(true);
    setDeleteError(null);

    try {
      await onDelete(tagToDelete.id);
      setPendingDelete(null);

      if (editingTagId === tagToDelete.id) {
        cancelRename();
      }

      toast.success('Tag deleted.');
      onTagDeleted?.(tagToDelete.id);
    } catch (error) {
      setDeleteError(
        getTagErrorMessage(error, 'Unable to delete the tag. Please try again.'),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section
      aria-labelledby="tag-manager-heading"
      className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <h2 id="tag-manager-heading" className="text-base font-semibold text-slate-900">
        Manage tags
      </h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">
        Tags are private to your account. Deleting a tag removes it from every note.
      </p>

      {state.status === 'loading' && (
        <p role="status" className="mt-4 text-sm font-medium text-slate-700">
          Loading tags…
        </p>
      )}

      {state.status === 'error' && (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4">
          <p role="alert" className="text-sm leading-6 text-rose-800">
            {state.message}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
          >
            Retry
          </button>
        </div>
      )}

      {state.status === 'ready' && (
        <>
          <form onSubmit={handleCreate} noValidate className="mt-5">
            <label htmlFor={createInputId} className="block text-sm font-medium text-slate-800">
              Create a tag
            </label>
            <div className="mt-1.5 flex flex-col gap-2 sm:flex-row">
              <input
                id={createInputId}
                type="text"
                value={newTagName}
                onChange={(event) => {
                  setNewTagName(event.target.value);
                  setCreateError(null);
                }}
                maxLength={60}
                placeholder="e.g. Work"
                aria-invalid={createError !== null ? true : undefined}
                aria-describedby={createError !== null ? `${createInputId}-error` : undefined}
                className={inputClassName}
              />
              <button
                type="submit"
                disabled={creating}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {creating && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
                  />
                )}
                {creating ? 'Creating…' : 'Create tag'}
              </button>
            </div>
            {createError !== null && (
              <p id={`${createInputId}-error`} role="alert" className="mt-1.5 text-sm text-rose-600">
                {createError}
              </p>
            )}
          </form>

          <div className="mt-6">
            <h3 className="text-sm font-semibold text-slate-800">
              Your tags{' '}
              <span className="font-normal text-slate-500">({state.tags.length})</span>
            </h3>

            {state.tags.length === 0 ? (
              <p className="mt-2 text-sm leading-6 text-slate-600">
                No tags yet. Create your first tag above.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {state.tags.map((tag) => {
                  const isEditing = editingTagId === tag.id;
                  const renameInputId = `rename-tag-${tag.id}`;
                  const renameErrorId = `${renameInputId}-error`;

                  return (
                    <li key={tag.id} className="py-3">
                      {isEditing ? (
                        <form
                          onSubmit={(event) => {
                            void handleRename(event, tag);
                          }}
                          noValidate
                          className="flex flex-col gap-2 sm:flex-row sm:items-start"
                        >
                          <div className="min-w-0 flex-1">
                            <label htmlFor={renameInputId} className="sr-only">
                              New name for tag {tag.name}
                            </label>
                            <input
                              id={renameInputId}
                              type="text"
                              value={editingName}
                              onChange={(event) => {
                                setEditingName(event.target.value);
                                setRenameError(null);
                              }}
                              maxLength={60}
                              aria-invalid={renameError !== null ? true : undefined}
                              aria-describedby={
                                renameError !== null ? renameErrorId : undefined
                              }
                              className={inputClassName}
                            />
                            {renameError !== null && (
                              <p
                                id={renameErrorId}
                                role="alert"
                                className="mt-1.5 text-sm text-rose-600"
                              >
                                {renameError}
                              </p>
                            )}
                          </div>
                          <div className="flex shrink-0 gap-2">
                            <button
                              type="submit"
                              disabled={renaming}
                              className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-400"
                            >
                              {renaming ? 'Saving…' : 'Save'}
                            </button>
                            <button
                              type="button"
                              onClick={cancelRename}
                              disabled={renaming}
                              className={secondaryButtonClassName}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="break-all text-sm font-medium text-slate-900">
                            {tag.name}
                          </span>
                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                startRename(tag);
                              }}
                              disabled={busy}
                              aria-label={`Rename tag ${tag.name}`}
                              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-sky-700 transition hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setPendingDelete(tag);
                              }}
                              disabled={busy}
                              aria-label={`Delete tag ${tag.name}`}
                              className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-rose-700 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}

      {pendingDelete !== null && (
        <ConfirmDialog
          title="Delete tag?"
          description={`This will remove "${pendingDelete.name}" from every note that uses it. This action cannot be undone.`}
          confirmLabel="Delete tag"
          loadingLabel="Deleting…"
          loading={deleting}
          error={deleteError}
          onCancel={() => {
            setPendingDelete(null);
            setDeleteError(null);
          }}
          onConfirm={() => {
            void handleDeleteConfirm();
          }}
        />
      )}
    </section>
  );
}
