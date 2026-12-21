import { useId, useRef, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { ApiError } from '../../../lib/api';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { exportNotes, importNotes } from '../api/notes-api';
import type { ImportSummary, NotesExportDocument } from '../types';
import { createExportFilename, downloadJsonFile } from '../utils/export-download';
import {
  IMPORT_MAX_FILE_BYTES,
  validateImportDocument,
} from '../utils/import-validation';
import { getNoteErrorMessage } from '../utils/note-errors';

interface PendingImport {
  document: NotesExportDocument;
  fileName: string;
}

interface NotesTransferControlsProps {
  onImported: () => void;
}

const secondaryButtonClassName =
  'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 disabled:cursor-not-allowed disabled:opacity-60';

function getTransferErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.code === 'PAYLOAD_TOO_LARGE') {
    return 'This file is too large. Import files must be 1 MB or smaller.';
  }

  return getNoteErrorMessage(error, fallback);
}

function formatImportSummary(summary: ImportSummary): string {
  const noteLabel = summary.notesImported === 1 ? 'note' : 'notes';
  let message = `Imported ${summary.notesImported} ${noteLabel}.`;

  if (summary.tagsCreated > 0) {
    const tagLabel = summary.tagsCreated === 1 ? 'tag' : 'tags';
    message += ` ${summary.tagsCreated} new ${tagLabel} created.`;
  }

  if (summary.tagsReused > 0) {
    const tagLabel = summary.tagsReused === 1 ? 'tag' : 'tags';
    message += ` ${summary.tagsReused} existing ${tagLabel} reused.`;
  }

  return message;
}

export function NotesTransferControls({ onImported }: NotesTransferControlsProps) {
  const importInputId = useId();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  async function handleExport(): Promise<void> {
    if (exporting) {
      return;
    }

    setExporting(true);

    try {
      const document = await exportNotes();
      downloadJsonFile(createExportFilename(document.exportedAt), document);
      toast.success('Notes exported.');
    } catch (error) {
      toast.error(
        getTransferErrorMessage(error, 'Unable to export your notes. Please try again.'),
      );
    } finally {
      setExporting(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];

    event.target.value = '';

    if (file === undefined) {
      return;
    }

    if (file.size > IMPORT_MAX_FILE_BYTES) {
      toast.error('This file is too large. Import files must be 1 MB or smaller.');
      return;
    }

    let text: string;

    try {
      text = await file.text();
    } catch {
      toast.error('Unable to read the selected file. Please try again.');
      return;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(text) as unknown;
    } catch {
      toast.error('This file is not valid JSON.');
      return;
    }

    const validationError = validateImportDocument(parsed);

    if (validationError !== undefined) {
      toast.error(validationError);
      return;
    }

    setImportError(null);
    setPendingImport({
      document: parsed as NotesExportDocument,
      fileName: file.name,
    });
  }

  async function handleConfirmImport(): Promise<void> {
    if (pendingImport === null) {
      return;
    }

    setImporting(true);
    setImportError(null);

    try {
      const { summary } = await importNotes(pendingImport.document);
      setPendingImport(null);
      toast.success(formatImportSummary(summary));
      onImported();
    } catch (error) {
      setImportError(
        getTransferErrorMessage(error, 'Unable to import notes. Please try again.'),
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void handleExport();
        }}
        disabled={exporting || importing}
        className={secondaryButtonClassName}
      >
        {exporting ? 'Exporting…' : 'Export notes'}
      </button>

      <input
        ref={importInputRef}
        id={importInputId}
        type="file"
        accept=".json,application/json"
        aria-label="Choose JSON file to import"
        className="sr-only"
        onChange={(event) => {
          void handleFileChange(event);
        }}
      />
      <button
        type="button"
        onClick={() => {
          importInputRef.current?.click();
        }}
        disabled={exporting || importing}
        className={secondaryButtonClassName}
      >
        {importing ? 'Importing…' : 'Import notes'}
      </button>

      {pendingImport !== null && (
        <ConfirmDialog
          title="Import notes?"
          description={`This will add ${pendingImport.document.notes.length} ${
            pendingImport.document.notes.length === 1 ? 'note' : 'notes'
          } from "${pendingImport.fileName}" to your account. Existing notes will not be changed.`}
          confirmLabel="Import notes"
          loadingLabel="Importing…"
          loading={importing}
          error={importError}
          tone="primary"
          onCancel={() => {
            setPendingImport(null);
            setImportError(null);
          }}
          onConfirm={() => {
            void handleConfirmImport();
          }}
        />
      )}
    </>
  );
}
