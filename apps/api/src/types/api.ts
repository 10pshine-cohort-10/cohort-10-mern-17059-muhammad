import type { NoteTagSummary, TiptapDocument } from './note.js';

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
  uptimeSeconds: number;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
}

export interface PublicUser extends UserSummary {
  createdAt: string;
}

export interface RegisterResponse {
  user: PublicUser;
}

export interface LoginResponse {
  user: UserSummary;
  accessToken: string;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface CurrentUserResponse {
  user: PublicUser;
}

export interface NoteDto {
  id: string;
  title: string;
  content: TiptapDocument;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  tags: NoteTagSummary[];
}

export interface NoteResponse {
  note: NoteDto;
}

export interface NoteListResponse {
  notes: NoteDto[];
}

export interface TagDto {
  id: string;
  name: string;
  createdAt: string;
}

export interface TagResponse {
  tag: TagDto;
}

export interface TagListResponse {
  tags: TagDto[];
}

export interface NoteExportNoteDto {
  title: string;
  content: TiptapDocument;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export interface NotesExportResponse {
  format: 'notes-app-export';
  version: 1;
  exportedAt: string;
  notes: NoteExportNoteDto[];
}

export interface ImportSummary {
  notesImported: number;
  tagsCreated: number;
  tagsReused: number;
}

export interface ImportNotesResponse {
  summary: ImportSummary;
}

export interface ValidationErrorDetail {
  field: string;
  message: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details: unknown[];
  };
}
