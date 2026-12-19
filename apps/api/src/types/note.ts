export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface NoteTagSummary {
  id: string;
  name: string;
}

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
