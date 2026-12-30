import type { TiptapDocument, TiptapNode } from '../types';

export const EMPTY_NOTE_DOCUMENT: TiptapDocument = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};

function collectNodeText(node: TiptapNode): string {
  if (node.type === 'text') {
    return node.text ?? '';
  }

  if (node.type === 'hardBreak') {
    return '\n';
  }

  const inner = (node.content ?? []).map(collectNodeText).join('');

  switch (node.type) {
    case 'blockquote':
    case 'codeBlock':
    case 'heading':
    case 'listItem':
    case 'paragraph':
      return `${inner} `;
    default:
      return inner;
  }
}

export function extractPlainText(document: TiptapDocument): string {
  return (document.content ?? [])
    .map(collectNodeText)
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createNotePreview(document: TiptapDocument, maxLength = 180): string {
  const text = extractPlainText(document);

  if (text.length === 0) {
    return 'No text content yet.';
  }

  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength).trimEnd()}…`;
}
