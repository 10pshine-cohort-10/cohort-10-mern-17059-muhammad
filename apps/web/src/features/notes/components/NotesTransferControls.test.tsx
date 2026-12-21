import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { ApiError } from '../../../lib/api';
import { exportNotes, importNotes } from '../api/notes-api';
import type { NotesExportDocument } from '../types';
import { createExportFilename, downloadJsonFile } from '../utils/export-download';
import { NotesTransferControls } from './NotesTransferControls';

jest.mock('../api/notes-api', () => ({
  exportNotes: jest.fn(),
  importNotes: jest.fn(),
}));

jest.mock('../utils/export-download', () => ({
  createExportFilename: jest.fn(),
  downloadJsonFile: jest.fn(),
}));

jest.mock('sonner', () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

const exportNotesMock = jest.mocked(exportNotes);
const importNotesMock = jest.mocked(importNotes);
const createExportFilenameMock = jest.mocked(createExportFilename);
const downloadJsonFileMock = jest.mocked(downloadJsonFile);
const toastErrorMock = jest.mocked(toast.error);
const toastSuccessMock = jest.mocked(toast.success);

const exportDocument: NotesExportDocument = {
  format: 'notes-app-export',
  version: 1,
  exportedAt: '2026-12-15T09:00:00.000Z',
  notes: [
    {
      title: 'First note',
      content: { type: 'doc', content: [{ type: 'paragraph' }] },
      isPinned: false,
      isArchived: false,
      createdAt: '2026-12-14T08:00:00.000Z',
      updatedAt: '2026-12-15T09:00:00.000Z',
      tags: ['Work'],
    },
    {
      title: 'Second note',
      content: { type: 'doc' },
      isPinned: true,
      isArchived: true,
      createdAt: '2026-12-13T08:00:00.000Z',
      updatedAt: '2026-12-14T09:00:00.000Z',
      tags: [],
    },
  ],
};

function createJsonFile(
  content: string,
  name = 'notes-export.json',
  type = 'application/json',
): File {
  return new File([content], name, { type });
}

function renderControls(onImported = jest.fn()) {
  render(<NotesTransferControls onImported={onImported} />);
  return { onImported };
}

describe('NotesTransferControls', () => {
  beforeEach(() => {
    exportNotesMock.mockReset();
    importNotesMock.mockReset();
    createExportFilenameMock.mockReset();
    createExportFilenameMock.mockReturnValue('notes-export-2026-12-15.json');
    downloadJsonFileMock.mockReset();
    toastErrorMock.mockReset();
    toastSuccessMock.mockReset();
  });

  it('exports notes and downloads them as a JSON file', async () => {
    const user = userEvent.setup();
    exportNotesMock.mockResolvedValue(exportDocument);

    renderControls();

    await user.click(screen.getByRole('button', { name: 'Export notes' }));

    await waitFor(() => {
      expect(exportNotesMock).toHaveBeenCalledTimes(1);
    });
    expect(createExportFilenameMock).toHaveBeenCalledWith('2026-12-15T09:00:00.000Z');
    expect(downloadJsonFileMock).toHaveBeenCalledWith(
      'notes-export-2026-12-15.json',
      exportDocument,
    );
    expect(toastSuccessMock).toHaveBeenCalledWith('Notes exported.');
    expect(screen.getByRole('button', { name: 'Export notes' })).toBeEnabled();
  });

  it('shows an error toast when exporting fails', async () => {
    const user = userEvent.setup();
    exportNotesMock.mockRejectedValue(
      new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'),
    );

    renderControls();

    await user.click(screen.getByRole('button', { name: 'Export notes' }));

    expect(await screen.findByRole('button', { name: 'Export notes' })).toBeEnabled();
    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('Unable to reach the server.');
    });
    expect(downloadJsonFileMock).not.toHaveBeenCalled();
  });

  it('confirms before importing and refreshes the dashboard after success', async () => {
    const user = userEvent.setup();
    const { onImported } = renderControls();
    importNotesMock.mockResolvedValue({
      summary: { notesImported: 2, tagsCreated: 1, tagsReused: 1 },
    });

    const input = screen.getByLabelText('Choose JSON file to import');
    await user.upload(input, createJsonFile(JSON.stringify(exportDocument)));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Import notes?')).toBeInTheDocument();
    expect(within(dialog).getByText(/2 notes/)).toBeInTheDocument();
    expect(within(dialog).getByText(/notes-export\.json/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(importNotesMock).not.toHaveBeenCalled();

    await user.upload(input, createJsonFile(JSON.stringify(exportDocument)));
    const reopenedDialog = await screen.findByRole('dialog');
    await user.click(
      within(reopenedDialog).getByRole('button', { name: 'Import notes' }),
    );

    await waitFor(() => {
      expect(importNotesMock).toHaveBeenCalledWith(exportDocument);
    });
    expect(toastSuccessMock).toHaveBeenCalledWith(
      'Imported 2 notes. 1 new tag created. 1 existing tag reused.',
    );
    expect(onImported).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows an API error inside the import dialog and keeps it open', async () => {
    const user = userEvent.setup();
    const { onImported } = renderControls();
    importNotesMock.mockRejectedValue(
      new ApiError(
        400,
        'VALIDATION_ERROR',
        'Please check the submitted information.',
        [{ field: 'notes.0.content', message: 'Invalid note content.' }],
      ),
    );

    await user.upload(
      screen.getByLabelText('Choose JSON file to import'),
      createJsonFile(JSON.stringify(exportDocument)),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Import notes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Invalid note content.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onImported).not.toHaveBeenCalled();
  });

  it('reports payload-too-large errors from the import endpoint', async () => {
    const user = userEvent.setup();
    renderControls();
    importNotesMock.mockRejectedValue(
      new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Payload too large.'),
    );

    await user.upload(
      screen.getByLabelText('Choose JSON file to import'),
      createJsonFile(JSON.stringify(exportDocument)),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Import notes' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This file is too large. Import files must be 1 MB or smaller.',
    );
  });

  it('rejects invalid JSON files before opening the confirmation dialog', async () => {
    const user = userEvent.setup();
    renderControls();

    await user.upload(
      screen.getByLabelText('Choose JSON file to import'),
      createJsonFile('{ not valid json'),
    );

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith('This file is not valid JSON.');
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('rejects JSON documents that do not match the export format', async () => {
    const user = userEvent.setup();
    renderControls();

    await user.upload(
      screen.getByLabelText('Choose JSON file to import'),
      createJsonFile(JSON.stringify({ ...exportDocument, version: 2 })),
    );

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        'Import file is invalid: version must be 1.',
      );
    });
    expect(importNotesMock).not.toHaveBeenCalled();
  });

  it('rejects files larger than 1 MB', async () => {
    const user = userEvent.setup();
    renderControls();
    const oversized = new File(['x'.repeat(1024 * 1024 + 1)], 'large.json', {
      type: 'application/json',
    });

    await user.upload(screen.getByLabelText('Choose JSON file to import'), oversized);

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        'This file is too large. Import files must be 1 MB or smaller.',
      );
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
