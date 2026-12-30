import { ApiError } from '../../../lib/api';
import { getTagErrorMessage, getTagFieldError } from './tag-errors';

describe('tag error messages', () => {
  it('maps duplicate names to a helpful message', () => {
    const error = new ApiError(409, 'TAG_ALREADY_EXISTS', 'Tag already exists.');

    expect(getTagErrorMessage(error)).toBe('A tag with that name already exists.');
  });

  it('returns the first validation detail message', () => {
    const error = new ApiError(400, 'VALIDATION_ERROR', 'Invalid input.', [
      { field: 'name', message: 'Tag name is required.' },
    ]);

    expect(getTagErrorMessage(error)).toBe('Tag name is required.');
    expect(getTagFieldError(error, 'name')).toBe('Tag name is required.');
    expect(getTagFieldError(error, 'other')).toBeUndefined();
  });

  it('hides unexpected server details behind a generic message', () => {
    const error = new ApiError(500, 'INTERNAL_ERROR', 'Database exploded.');

    expect(getTagErrorMessage(error)).toBe(
      'The server could not complete the request. Please try again shortly.',
    );
  });

  it('uses the provided fallback for non-API errors', () => {
    expect(getTagErrorMessage(new Error('boom'), 'Fallback.')).toBe('Fallback.');
  });
});
