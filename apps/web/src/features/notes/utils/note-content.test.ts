import type { TiptapDocument } from '../types';
import { createNotePreview, extractPlainText } from './note-content';
import { validateNoteTitle } from '../validation';

const document: TiptapDocument = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Project plan' }],
    },
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Review ' },
        { type: 'text', text: 'the roadmap', marks: [{ type: 'bold' }] },
        { type: 'text', text: '.' },
      ],
    },
    {
      type: 'bulletList',
      content: [
        {
          type: 'listItem',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'First task' }],
            },
          ],
        },
      ],
    },
  ],
};

describe('note content helpers', () => {
  it('extracts readable text from Tiptap content', () => {
    expect(extractPlainText(document)).toBe('Project plan Review the roadmap. First task');
  });

  it('creates a fallback preview for empty content', () => {
    expect(createNotePreview({ type: 'doc', content: [] })).toBe('No text content yet.');
  });

  it('truncates long previews', () => {
    const preview = createNotePreview(
      {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'abcdefghij' }] }],
      },
      5,
    );

    expect(preview).toBe('abcde…');
  });
});

describe('note title validation', () => {
  it('requires a non-empty title', () => {
    expect(validateNoteTitle('   ')).toBe('Title is required.');
  });

  it('rejects titles over 200 characters', () => {
    expect(validateNoteTitle('a'.repeat(201))).toBe(
      'Title must be at most 200 characters.',
    );
  });

  it('accepts trimmed titles up to 200 characters', () => {
    expect(validateNoteTitle('  Meeting notes  ')).toBeUndefined();
    expect(validateNoteTitle('a'.repeat(200))).toBeUndefined();
  });
});
