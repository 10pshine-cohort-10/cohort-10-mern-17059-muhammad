import { createExportFilename, downloadJsonFile } from './export-download';

describe('export download utilities', () => {
  it('builds a dated export filename', () => {
    expect(createExportFilename('2026-12-15T09:00:00.000Z')).toBe(
      'notes-export-2026-12-15.json',
    );
  });

  it('falls back to the current date for an invalid timestamp', () => {
    expect(createExportFilename('not-a-date')).toMatch(
      /^notes-export-\d{4}-\d{2}-\d{2}\.json$/,
    );
  });

  it('downloads the document as formatted JSON and revokes the object URL', () => {
    const createObjectURLMock = jest.fn((_blob: Blob) => 'blob:notes-export');
    const revokeObjectURLMock = jest.fn();
    let clickedDownload: string | null = null;
    let clickedHref: string | null = null;
    let clickedRel: string | null = null;

    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: createObjectURLMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: revokeObjectURLMock,
    });

    const clickSpy = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function handleClick(this: HTMLAnchorElement) {
        clickedDownload = this.download;
        clickedHref = this.getAttribute('href');
        clickedRel = this.rel;
      });

    const documentData = { format: 'notes-app-export', notes: [] };
    downloadJsonFile('notes-export-2026-12-15.json', documentData);

    expect(createObjectURLMock).toHaveBeenCalledTimes(1);
    const blob = createObjectURLMock.mock.calls[0]?.[0] as unknown as Blob;
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/json');
    expect(clickedDownload).toBe('notes-export-2026-12-15.json');
    expect(clickedHref).toBe('blob:notes-export');
    expect(clickedRel).toBe('noopener');
    expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:notes-export');
    expect(document.querySelector('a[download]')).not.toBeInTheDocument();

    clickSpy.mockRestore();
  });
});
