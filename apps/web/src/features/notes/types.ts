export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface TiptapMark {
  type: string;
  attrs?: Record<string, JsonValue>;
}

export interface TiptapNode {
  type: string;
  text?: string;
  attrs?: Record<string, JsonValue>;
  marks?: TiptapMark[];
  content?: TiptapNode[];
}

export interface TiptapDocument {
  type: 'doc';
  content?: TiptapNode[];
}

export interface NoteTagSummary {
  id: string;
  name: string;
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

export interface CreateNoteInput {
  title: string;
  content: TiptapDocument;
}

export interface UpdateNoteInput {
  title?: string;
  content?: TiptapDocument;
  isPinned?: boolean;
  isArchived?: boolean;
}

export type NoteListQuery = {
  search?: string;
  tagId?: string;
  isPinned?: boolean;
  isArchived?: boolean;
};

export interface NoteExportNote {
  title: string;
  content: TiptapDocument;
  isPinned: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  tags: string[];
}

export interface NotesExportDocument {
  format: 'notes-app-export';
  version: 1;
  exportedAt: string;
  notes: NoteExportNote[];
}

export interface ImportSummary {
  notesImported: number;
  tagsCreated: number;
  tagsReused: number;
}

export interface ImportNotesResponse {
  summary: ImportSummary;
}
