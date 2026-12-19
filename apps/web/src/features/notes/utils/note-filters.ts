import type { NoteDto, NoteListQuery } from '../types';

export type ArchiveFilter = 'active' | 'archived' | 'all';
export type PinnedFilter = 'any' | 'pinned' | 'unpinned';

export interface NoteFilterState {
  search: string;
  tagId: string;
  pinned: PinnedFilter;
  archive: ArchiveFilter;
}

export function buildNoteListQuery(filters: NoteFilterState): NoteListQuery {
  const search = filters.search.trim();

  return {
    ...(search.length > 0 ? { search } : {}),
    ...(filters.tagId.length > 0 ? { tagId: filters.tagId } : {}),
    ...(filters.pinned !== 'any'
      ? { isPinned: filters.pinned === 'pinned' }
      : {}),
    ...(filters.archive !== 'all'
      ? { isArchived: filters.archive === 'archived' }
      : {}),
  };
}

export function hasActiveNoteFilters(filters: NoteFilterState): boolean {
  return (
    filters.search.trim().length > 0 ||
    filters.tagId.length > 0 ||
    filters.pinned !== 'any' ||
    filters.archive !== 'active'
  );
}

export function matchesNotePropertyFilters(
  note: NoteDto,
  query: NoteListQuery,
): boolean {
  if (query.isPinned !== undefined && note.isPinned !== query.isPinned) {
    return false;
  }

  if (query.isArchived !== undefined && note.isArchived !== query.isArchived) {
    return false;
  }

  return true;
}

export function sortNotesByRecentActivity(notes: NoteDto[]): NoteDto[] {
  return [...notes].sort((left, right) => {
    const updatedComparison =
      new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime();

    if (updatedComparison !== 0) {
      return updatedComparison;
    }

    return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
  });
}
