import { useId } from 'react';
import type { TagDto } from '../../tags/types';
import type { ArchiveFilter, PinnedFilter } from '../utils/note-filters';

interface NoteFiltersProps {
  archive: ArchiveFilter;
  hasActiveFilters: boolean;
  onArchiveChange: (value: ArchiveFilter) => void;
  onClear: () => void;
  onPinnedChange: (value: PinnedFilter) => void;
  onSearchChange: (value: string) => void;
  onTagChange: (value: string) => void;
  pinned: PinnedFilter;
  search: string;
  tagId: string;
  tags: TagDto[];
  tagsLoading?: boolean;
}

const selectClassName =
  'mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20';

const labelClassName = 'block text-sm font-medium text-slate-800';

export function NoteFilters({
  archive,
  hasActiveFilters,
  onArchiveChange,
  onClear,
  onPinnedChange,
  onSearchChange,
  onTagChange,
  pinned,
  search,
  tagId,
  tags,
  tagsLoading = false,
}: NoteFiltersProps) {
  const searchId = useId();
  const archiveId = useId();
  const pinnedId = useId();
  const tagIdValue = useId();

  return (
    <section
      aria-labelledby="note-filters-heading"
      className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="note-filters-heading" className="text-base font-semibold text-slate-900">
          Find notes
        </h2>
        <button
          type="button"
          onClick={onClear}
          disabled={!hasActiveFilters}
          className="rounded-lg px-2.5 py-1.5 text-sm font-medium text-sky-700 transition hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
        >
          Clear filters
        </button>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="xl:col-span-2">
          <label htmlFor={searchId} className={labelClassName}>
            Search notes
          </label>
          <input
            id={searchId}
            type="search"
            value={search}
            onChange={(event) => {
              onSearchChange(event.target.value);
            }}
            placeholder="Search titles and content"
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
          />
        </div>

        <div>
          <label htmlFor={archiveId} className={labelClassName}>
            Show
          </label>
          <select
            id={archiveId}
            value={archive}
            onChange={(event) => {
              onArchiveChange(event.target.value as ArchiveFilter);
            }}
            className={selectClassName}
          >
            <option value="active">Active notes</option>
            <option value="archived">Archived notes</option>
            <option value="all">All notes</option>
          </select>
        </div>

        <div>
          <label htmlFor={pinnedId} className={labelClassName}>
            Pinned
          </label>
          <select
            id={pinnedId}
            value={pinned}
            onChange={(event) => {
              onPinnedChange(event.target.value as PinnedFilter);
            }}
            className={selectClassName}
          >
            <option value="any">Any pinned state</option>
            <option value="pinned">Pinned only</option>
            <option value="unpinned">Unpinned only</option>
          </select>
        </div>

        <div className="md:col-span-2 xl:col-span-2">
          <label htmlFor={tagIdValue} className={labelClassName}>
            Tag
          </label>
          <select
            id={tagIdValue}
            value={tagId}
            onChange={(event) => {
              onTagChange(event.target.value);
            }}
            disabled={tagsLoading}
            className={`${selectClassName} disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500`}
          >
            <option value="">All tags</option>
            {tags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
          {tagsLoading && (
            <p className="mt-1.5 text-xs text-slate-500">Loading tags…</p>
          )}
        </div>
      </div>
    </section>
  );
}
