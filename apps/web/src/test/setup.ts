import '@testing-library/jest-dom';
import { cleanup } from '@testing-library/react';
import { TextDecoder, TextEncoder } from 'node:util';

if (typeof globalThis.TextEncoder === 'undefined') {
  Object.assign(globalThis, { TextEncoder, TextDecoder });
}

// ProseMirror/Tiptap rely on layout APIs that jsdom does not implement.
function createZeroRect(): DOMRect {
  return {
    bottom: 0,
    height: 0,
    left: 0,
    right: 0,
    top: 0,
    width: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  };
}

if (typeof Range.prototype.getClientRects === 'undefined') {
  Range.prototype.getClientRects = () => ({
    0: createZeroRect(),
    item: () => createZeroRect(),
    length: 1,
    [Symbol.iterator]: function* iterator() {
      yield createZeroRect();
    },
  }) as unknown as DOMRectList;
}

if (typeof Range.prototype.getBoundingClientRect === 'undefined') {
  Range.prototype.getBoundingClientRect = createZeroRect;
}

if (typeof document.elementFromPoint === 'undefined') {
  document.elementFromPoint = () => null;
}

// jsdom's File/Blob implementation may not expose the async text() helper.
if (typeof Blob.prototype.text === 'undefined') {
  Blob.prototype.text = function readBlobText(this: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        resolve(typeof reader.result === 'string' ? reader.result : '');
      };
      reader.onerror = () => {
        reject(reader.error);
      };
      reader.readAsText(this);
    });
  };
}

afterEach(() => {
  cleanup();
});
