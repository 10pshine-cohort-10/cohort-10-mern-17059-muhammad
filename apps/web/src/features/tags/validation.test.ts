import { TAG_NAME_MAX_LENGTH, validateTagName } from './validation';

describe('tag name validation', () => {
  it('requires a non-empty trimmed name', () => {
    expect(validateTagName('')).toBe('Tag name is required.');
    expect(validateTagName('   ')).toBe('Tag name is required.');
  });

  it('accepts trimmed names up to the maximum length', () => {
    expect(validateTagName('  Work  ')).toBeUndefined();
    expect(validateTagName('a'.repeat(TAG_NAME_MAX_LENGTH))).toBeUndefined();
  });

  it('rejects names longer than the maximum length', () => {
    expect(validateTagName('a'.repeat(TAG_NAME_MAX_LENGTH + 1))).toBe(
      'Tag name must be at most 50 characters.',
    );
  });

  it('rejects control characters', () => {
    expect(validateTagName('Work\u0007')).toBe('Tag name contains unsupported characters.');
  });
});
