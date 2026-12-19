import type { NotesExportDocument } from '../types';

export const IMPORT_MAX_FILE_BYTES = 1024 * 1024;
export const IMPORT_MAX_NOTES = 500;
export const IMPORT_MAX_TAGS_PER_NOTE = 50;
export const IMPORT_TITLE_MAX_LENGTH = 200;
export const IMPORT_TAG_NAME_MAX_LENGTH = 50;
export const EXPORT_FORMAT = 'notes-app-export';
export const EXPORT_VERSION = 1;

const exportDocumentKeys = new Set(['format', 'version', 'exportedAt', 'notes']);
const exportNoteKeys = new Set([
  'title',
  'content',
  'isPinned',
  'isArchived',
  'createdAt',
  'updatedAt',
  'tags',
]);
const contentRootKeys = new Set(['type', 'content']);
const isoUtcDatePattern =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/;
const controlCharacterPattern = /[\u0000-\u001f\u007f]/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalid(message: string): string {
  return `Import file is invalid: ${message}`;
}

function hasUnsupportedKey(
  value: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
): boolean {
  return Object.keys(value).some((key) => !allowedKeys.has(key));
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }

  const match = isoUtcDatePattern.exec(value);

  if (match === null) {
    return false;
  }

  const milliseconds = Date.parse(value);

  if (Number.isNaN(milliseconds)) {
    return false;
  }

  const date = new Date(milliseconds);
  const [, year, month, day, hour, minute, second] = match;

  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() + 1 === Number(month) &&
    date.getUTCDate() === Number(day) &&
    date.getUTCHours() === Number(hour) &&
    date.getUTCMinutes() === Number(minute) &&
    date.getUTCSeconds() === Number(second)
  );
}

function validateContent(value: unknown, noteIndex: number): string | undefined {
  if (!isRecord(value)) {
    return invalid(`notes[${noteIndex}].content must be a rich-text document.`);
  }

  if (hasUnsupportedKey(value, contentRootKeys)) {
    return invalid(`notes[${noteIndex}].content contains an unsupported field.`);
  }

  if (value.type !== 'doc') {
    return invalid(`notes[${noteIndex}].content must be a rich-text document.`);
  }

  if (value.content !== undefined && !Array.isArray(value.content)) {
    return invalid(`notes[${noteIndex}].content must contain a list of nodes.`);
  }

  return undefined;
}

function validateTags(value: unknown, noteIndex: number): string | undefined {
  if (!Array.isArray(value)) {
    return invalid(`notes[${noteIndex}].tags must be an array of tag names.`);
  }

  if (value.length > IMPORT_MAX_TAGS_PER_NOTE) {
    return invalid(
      `notes[${noteIndex}] has more than ${IMPORT_MAX_TAGS_PER_NOTE} tags.`,
    );
  }

  for (const tag of value) {
    if (typeof tag !== 'string') {
      return invalid(`notes[${noteIndex}].tags must be an array of tag names.`);
    }

    const trimmed = tag.trim();

    if (trimmed.length === 0) {
      return invalid(`notes[${noteIndex}] contains an empty tag name.`);
    }

    if (trimmed.length > IMPORT_TAG_NAME_MAX_LENGTH) {
      return invalid(
        `notes[${noteIndex}] contains a tag longer than ${IMPORT_TAG_NAME_MAX_LENGTH} characters.`,
      );
    }

    if (controlCharacterPattern.test(trimmed)) {
      return invalid(`notes[${noteIndex}] contains a tag with unsupported characters.`);
    }
  }

  return undefined;
}

function validateNote(value: unknown, noteIndex: number): string | undefined {
  if (!isRecord(value)) {
    return invalid(`notes[${noteIndex}] must be an object.`);
  }

  if (hasUnsupportedKey(value, exportNoteKeys)) {
    return invalid(`notes[${noteIndex}] contains an unsupported field.`);
  }

  if (typeof value.title !== 'string') {
    return invalid(`notes[${noteIndex}].title is required.`);
  }

  const title = value.title.trim();

  if (title.length === 0) {
    return invalid(`notes[${noteIndex}].title is required.`);
  }

  if (title.length > IMPORT_TITLE_MAX_LENGTH) {
    return invalid(
      `notes[${noteIndex}].title must be at most ${IMPORT_TITLE_MAX_LENGTH} characters.`,
    );
  }

  const contentError = validateContent(value.content, noteIndex);

  if (contentError !== undefined) {
    return contentError;
  }

  if (typeof value.isPinned !== 'boolean') {
    return invalid(`notes[${noteIndex}].isPinned must be a boolean.`);
  }

  if (typeof value.isArchived !== 'boolean') {
    return invalid(`notes[${noteIndex}].isArchived must be a boolean.`);
  }

  if (!isIsoTimestamp(value.createdAt)) {
    return invalid(`notes[${noteIndex}].createdAt must be an ISO 8601 timestamp.`);
  }

  if (!isIsoTimestamp(value.updatedAt)) {
    return invalid(`notes[${noteIndex}].updatedAt must be an ISO 8601 timestamp.`);
  }

  return validateTags(value.tags, noteIndex);
}

export function validateImportDocument(value: unknown): string | undefined {
  if (!isRecord(value)) {
    return invalid('the file must contain a JSON object.');
  }

  if (hasUnsupportedKey(value, exportDocumentKeys)) {
    return invalid('the document contains an unsupported field.');
  }

  if (value.format !== EXPORT_FORMAT) {
    return invalid(`format must be "${EXPORT_FORMAT}".`);
  }

  if (value.version !== EXPORT_VERSION) {
    return invalid(`version must be ${EXPORT_VERSION}.`);
  }

  if (!isIsoTimestamp(value.exportedAt)) {
    return invalid('exportedAt must be an ISO 8601 timestamp.');
  }

  if (!Array.isArray(value.notes)) {
    return invalid('notes must be an array.');
  }

  if (value.notes.length > IMPORT_MAX_NOTES) {
    return invalid(`a single import can contain at most ${IMPORT_MAX_NOTES} notes.`);
  }

  for (let index = 0; index < value.notes.length; index += 1) {
    const noteError = validateNote(value.notes[index], index);

    if (noteError !== undefined) {
      return noteError;
    }
  }

  return undefined;
}

export function isNotesExportDocument(value: unknown): value is NotesExportDocument {
  return validateImportDocument(value) === undefined;
}
