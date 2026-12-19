import { apiClient } from '../../../lib/api/client';
import type {
  CreateNoteInput,
  ImportNotesResponse,
  NoteListQuery,
  NoteListResponse,
  NoteResponse,
  NotesExportDocument,
  UpdateNoteInput,
} from '../types';

export function listNotes(
  query: NoteListQuery = {},
  signal?: AbortSignal,
): Promise<NoteListResponse> {
  return apiClient.get<NoteListResponse>('/v1/notes', { query, signal });
}

export function getNote(noteId: string, signal?: AbortSignal): Promise<NoteResponse> {
  return apiClient.get<NoteResponse>(`/v1/notes/${encodeURIComponent(noteId)}`, { signal });
}

export function createNote(input: CreateNoteInput): Promise<NoteResponse> {
  return apiClient.post<NoteResponse>('/v1/notes', input);
}

export function updateNote(noteId: string, input: UpdateNoteInput): Promise<NoteResponse> {
  return apiClient.patch<NoteResponse>(
    `/v1/notes/${encodeURIComponent(noteId)}`,
    input,
  );
}

export function deleteNote(noteId: string): Promise<void> {
  return apiClient.delete<void>(`/v1/notes/${encodeURIComponent(noteId)}`);
}

export function setNoteTags(noteId: string, tagIds: string[]): Promise<NoteResponse> {
  return apiClient.put<NoteResponse>(
    `/v1/notes/${encodeURIComponent(noteId)}/tags`,
    { tagIds },
  );
}

export function exportNotes(signal?: AbortSignal): Promise<NotesExportDocument> {
  return apiClient.get<NotesExportDocument>('/v1/notes/export', { signal });
}

export function importNotes(document: NotesExportDocument): Promise<ImportNotesResponse> {
  return apiClient.post<ImportNotesResponse>('/v1/notes/import', document);
}
