import type { NoteDto } from '../types';
import {
  buildNoteListQuery,
  hasActiveNoteFilters,
  matchesNotePropertyFilters,
  sortNotesByRecentActivity,
} from './note-filters';

function createNote(overrides: Partial<NoteDto> = {}): NoteDto {
  return {
    id: 'note-1',
    title: 'First note',
    content: { type: 'doc', content: [] },
    isPinned: false,
    isArchived: false,
    createdAt: '2026-12-15T09:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
    tags: [],
    ...overrides,
  };
}

describe('note filters', () => {
  it('builds the default query for active notes', () => {
    expect(
      buildNoteListQuery({ search: '  ', tagId: '', pinned: 'any', archive: 'active' }),
    ).toEqual({ isArchived: false });
  });

  it('combines trimmed search, tag, pinned, and archive filters', () => {
    expect(
      buildNoteListQuery({
        search: '  roadmap ',
        tagId: 'tag-1',
        pinned: 'pinned',
        archive: 'archived',
      }),
    ).toEqual({
      search: 'roadmap',
      tagId: 'tag-1',
      isPinned: true,
      isArchived: true,
    });
  });

  it('omits the archived filter when showing all notes and supports unpinned', () => {
    expect(
      buildNoteListQuery({
        search: '',
        tagId: '',
        pinned: 'unpinned',
        archive: 'all',
      }),
    ).toEqual({ isPinned: false });
  });

  it('reports whether filters differ from the default active view', () => {
    expect(
      hasActiveNoteFilters({ search: '', tagId: '', pinned: 'any', archive: 'active' }),
    ).toBe(false);
    expect(
      hasActiveNoteFilters({
        search: '  ',
        tagId: '',
        pinned: 'any',
        archive: 'active',
      }),
    ).toBe(false);
    expect(
      hasActiveNoteFilters({ search: '', tagId: '', pinned: 'any', archive: 'archived' }),
    ).toBe(true);
    expect(
      hasActiveNoteFilters({ search: '', tagId: 'tag-1', pinned: 'any', archive: 'active' }),
    ).toBe(true);
  });

  it('checks pinned and archived values against a note', () => {
    const note = createNote({ isPinned: true, isArchived: false });

    expect(matchesNotePropertyFilters(note, {})).toBe(true);
    expect(matchesNotePropertyFilters(note, { isPinned: true })).toBe(true);
    expect(matchesNotePropertyFilters(note, { isPinned: false })).toBe(false);
    expect(matchesNotePropertyFilters(note, { isArchived: false })).toBe(true);
    expect(matchesNotePropertyFilters(note, { isArchived: true })).toBe(false);
  });

  it('sorts by updated time then created time without mutating the input', () => {
    const original = [
      createNote({ id: 'old', updatedAt: '2026-12-15T10:00:00.000Z' }),
      createNote({
        id: 'new',
        createdAt: '2026-12-15T09:00:00.000Z',
        updatedAt: '2026-12-16T10:00:00.000Z',
      }),
      createNote({
        id: 'old-created-later',
        createdAt: '2026-12-15T11:00:00.000Z',
        updatedAt: '2026-12-15T10:00:00.000Z',
      }),
    ];

    expect(sortNotesByRecentActivity(original).map((note) => note.id)).toEqual([
      'new',
      'old-created-later',
      'old',
    ]);
    expect(original.map((note) => note.id)).toEqual(['old', 'new', 'old-created-later']);
  });
});
