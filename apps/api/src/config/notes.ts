export const noteRules = Object.freeze({
  titleMaxLength: 200,
  contentMaxBytes: 256 * 1024,
  contentMaxDepth: 100,
  contentMaxNodes: 20_000,
  contentMaxTextLength: 200_000,
  contentMaxTypeLength: 64,
  contentMaxMarksPerNode: 50,
  contentMaxAttributeDepth: 20,
  searchMaxLength: 200,
  importMaxNotes: 500,
});

export const notesExport = Object.freeze({
  format: 'notes-app-export' as const,
  version: 1 as const,
});
