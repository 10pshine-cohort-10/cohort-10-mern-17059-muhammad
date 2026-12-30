export const TAG_NAME_MAX_LENGTH = 50;

const controlCharacterPattern = /[\u0000-\u001f\u007f]/;

export function validateTagName(name: string): string | undefined {
  const trimmed = name.trim();

  if (trimmed.length === 0) {
    return 'Tag name is required.';
  }

  if (trimmed.length > TAG_NAME_MAX_LENGTH) {
    return `Tag name must be at most ${TAG_NAME_MAX_LENGTH} characters.`;
  }

  if (controlCharacterPattern.test(trimmed)) {
    return 'Tag name contains unsupported characters.';
  }

  return undefined;
}
