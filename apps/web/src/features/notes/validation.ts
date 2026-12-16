export const NOTE_TITLE_MAX_LENGTH = 200;

export function validateNoteTitle(title: string): string | undefined {
  const trimmed = title.trim();

  if (trimmed.length === 0) {
    return 'Title is required.';
  }

  if (trimmed.length > NOTE_TITLE_MAX_LENGTH) {
    return `Title must be at most ${NOTE_TITLE_MAX_LENGTH} characters.`;
  }

  return undefined;
}
