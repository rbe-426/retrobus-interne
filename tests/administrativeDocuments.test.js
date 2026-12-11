import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readAdministrativePdf } from '../src/lib/administrativeDocuments.js';

const originalReader = globalThis.FileReader;
before(() => {
  globalThis.FileReader = class {
    readAsDataURL(file) {
      queueMicrotask(() => {
        if (file.error) return this.onerror();
        if (file.aborted) return this.onabort();
        this.result = file.dataUrl;
        this.onload();
      });
    }
  };
});
after(() => {
  if (originalReader) globalThis.FileReader = originalReader;
  else delete globalThis.FileReader;
});

const pdf = { name: 'document.PDF', type: '', size: 12, dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK' };

test('PDF import preserves the file bytes even when the browser omits its MIME type', async () => {
  assert.equal(await readAdministrativePdf(pdf), 'JVBERi0xLjQK');
});

test('PDF import rejects empty files, wrong types and unreadable content', async () => {
  for (const file of [
    { ...pdf, size: 0 },
    { ...pdf, name: 'image.png', type: 'image/png' },
    { ...pdf, dataUrl: '' }
  ]) await assert.rejects(readAdministrativePdf(file));
});

test('asynchronous file read failures and cancellation reject instead of allowing an empty import', async () => {
  await assert.rejects(readAdministrativePdf({ ...pdf, error: true }), /Lecture impossible/);
  await assert.rejects(readAdministrativePdf({ ...pdf, aborted: true }), /Lecture annulée/);
});
