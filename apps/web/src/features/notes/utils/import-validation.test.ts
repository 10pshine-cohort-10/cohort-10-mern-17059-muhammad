import {
  IMPORT_MAX_NOTES,
  IMPORT_MAX_TAGS_PER_NOTE,
  IMPORT_MAX_FILE_BYTES,
  isNotesExportDocument,
  validateImportDocument,
} from './import-validation';
import type { NotesExportDocument } from '../types';

function createValidDocument(): NotesExportDocument {
  return {
    format: 'notes-app-export',
    version: 1,
    exportedAt: '2026-12-15T09:00:00.000Z',
    notes: [
      {
        title: 'Meeting notes',
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Discuss the roadmap.' }],
            },
          ],
        },
        isPinned: true,
        isArchived: false,
        createdAt: '2026-12-14T08:00:00.000Z',
        updatedAt: '2026-12-15T09:00:00.000Z',
        tags: ['Work', 'Planning'],
      },
    ],
  };
}

describe('import validation', () => {
  it('accepts a valid notes export document', () => {
    const document = createValidDocument();

    expect(validateImportDocument(document)).toBeUndefined();
    expect(isNotesExportDocument(document)).toBe(true);
    expect(IMPORT_MAX_FILE_BYTES).toBe(1024 * 1024);
  });

  it('rejects non-object documents and unsupported format or version', () => {
    expect(validateImportDocument(null)).toBe(
      'Import file is invalid: the file must contain a JSON object.',
    );
    expect(validateImportDocument([])).toBe(
      'Import file is invalid: the file must contain a JSON object.',
    );
    expect(
      validateImportDocument({ ...createValidDocument(), format: 'other-format' }),
    ).toBe('Import file is invalid: format must be "notes-app-export".');
    expect(validateImportDocument({ ...createValidDocument(), version: 2 })).toBe(
      'Import file is invalid: version must be 1.',
    );
  });

  it('rejects unknown document and note fields', () => {
    expect(
      validateImportDocument({ ...createValidDocument(), userId: 'user-1' }),
    ).toBe('Import file is invalid: the document contains an unsupported field.');

    const document = createValidDocument();
    const documentWithUnknownNoteField = {
      ...document,
      notes: [{ ...document.notes[0], id: 'note-1' }],
    };

    expect(validateImportDocument(documentWithUnknownNoteField)).toBe(
      'Import file is invalid: notes[0] contains an unsupported field.',
    );
  });

  it('validates exportedAt and note timestamps', () => {
    expect(
      validateImportDocument({ ...createValidDocument(), exportedAt: 'yesterday' }),
    ).toBe('Import file is invalid: exportedAt must be an ISO 8601 timestamp.');
    expect(
      validateImportDocument({
        ...createValidDocument(),
        exportedAt: '2026-12-15T09:00:00+05:00',
      }),
    ).toBe('Import file is invalid: exportedAt must be an ISO 8601 timestamp.');
    expect(
      validateImportDocument({
        ...createValidDocument(),
        exportedAt: '2026-02-30T09:00:00.000Z',
      }),
    ).toBe('Import file is invalid: exportedAt must be an ISO 8601 timestamp.');
    expect(
      validateImportDocument({
        ...createValidDocument(),
        exportedAt: '2026-12-15T09:00:00Z',
      }),
    ).toBeUndefined();

    const document = createValidDocument();
    const invalidTimestampNote = {
      ...document,
      notes: [{ ...document.notes[0], updatedAt: '2026-12-15' }],
    };

    expect(validateImportDocument(invalidTimestampNote)).toBe(
      'Import file is invalid: notes[0].updatedAt must be an ISO 8601 timestamp.',
    );
  });

  it('rejects too many notes and malformed notes arrays', () => {
    const document = createValidDocument();

    expect(validateImportDocument({ ...document, notes: 'none' })).toBe(
      'Import file is invalid: notes must be an array.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: Array.from({ length: IMPORT_MAX_NOTES + 1 }, () => document.notes[0]),
      }),
    ).toBe(
      `Import file is invalid: a single import can contain at most ${IMPORT_MAX_NOTES} notes.`,
    );
  });

  it('validates note titles and booleans', () => {
    const document = createValidDocument();
    const baseNote = document.notes[0];

    expect(
      validateImportDocument({ ...document, notes: [{ ...baseNote, title: '   ' }] }),
    ).toBe('Import file is invalid: notes[0].title is required.');
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, title: 'x'.repeat(201) }],
      }),
    ).toBe(
      'Import file is invalid: notes[0].title must be at most 200 characters.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, isPinned: 'yes' }],
      }),
    ).toBe('Import file is invalid: notes[0].isPinned must be a boolean.');
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, isArchived: 1 }],
      }),
    ).toBe('Import file is invalid: notes[0].isArchived must be a boolean.');
  });

  it('validates the root of the rich-text content', () => {
    const document = createValidDocument();
    const baseNote = document.notes[0];

    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, content: { type: 'paragraph' } }],
      }),
    ).toBe(
      'Import file is invalid: notes[0].content must be a rich-text document.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, content: { type: 'doc', content: 'text' } }],
      }),
    ).toBe(
      'Import file is invalid: notes[0].content must contain a list of nodes.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, content: { type: 'doc', text: 'extra' } }],
      }),
    ).toBe('Import file is invalid: notes[0].content contains an unsupported field.');
  });

  it('validates tag arrays, limits, names, and control characters', () => {
    const document = createValidDocument();
    const baseNote = document.notes[0];

    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, tags: 'Work' }],
      }),
    ).toBe('Import file is invalid: notes[0].tags must be an array of tag names.');
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, tags: ['  '] }],
      }),
    ).toBe('Import file is invalid: notes[0] contains an empty tag name.');
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, tags: ['x'.repeat(51)] }],
      }),
    ).toBe(
      'Import file is invalid: notes[0] contains a tag longer than 50 characters.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: [{ ...baseNote, tags: ['Bad\u0000tag'] }],
      }),
    ).toBe(
      'Import file is invalid: notes[0] contains a tag with unsupported characters.',
    );
    expect(
      validateImportDocument({
        ...document,
        notes: [
          {
            ...baseNote,
            tags: Array.from({ length: IMPORT_MAX_TAGS_PER_NOTE + 1 }, () => 'Tag'),
          },
        ],
      }),
    ).toBe(
      `Import file is invalid: notes[0] has more than ${IMPORT_MAX_TAGS_PER_NOTE} tags.`,
    );
  });
});
