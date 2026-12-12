import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readAdministrativePdf, downloadAdministrativePdf, insuranceFormValues, insuranceStatus } from '../src/lib/administrativeDocuments.js';

test('saved insurance dates are adapted to date inputs without dropping the PDF', () => {
  const data = { attestationPath: 'JVBERi0xLjQK', dateValidityStart: '2026-01-01T00:00:00.000Z', dateValidityEnd: '2027-01-01T00:00:00.000Z' };
  const form = insuranceFormValues(data);
  assert.equal(form.dateValidityStart, '2026-01-01');
  assert.equal(form.dateValidityEnd, '2027-01-01');
  assert.equal(form.attestationPath, data.attestationPath);
  assert.equal(insuranceFormValues(null).dateValidityEnd, '');
});

test('an imported insurance PDF without dates is incomplete, not missing', () => {
  assert.equal(insuranceStatus({ attestationPath: 'pdf', dateValidityEnd: null }), 'incomplete');
  assert.equal(insuranceStatus({ attestationPath: 'pdf', isActive: true }), 'ok');
  assert.equal(insuranceStatus({ dateValidityEnd: '2025-01-01', isActive: false }), 'expired');
  assert.equal(insuranceStatus(null), 'missing');
});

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

test('PDF downloads preserve old/new document bytes, filenames and release object URLs', async (t) => {
  const links = [];
  const blobs = [];
  const cleanup = [];
  const revoked = [];
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.equal(delay, 60000);
    cleanup.push(callback);
  });
  t.mock.method(URL, 'createObjectURL', (blob) => {
    blobs.push(blob);
    return `blob:pdf-${blobs.length}`;
  });
  t.mock.method(URL, 'revokeObjectURL', url => revoked.push(url));
  const originalDocument = globalThis.document;
  globalThis.document = {
    createElement: () => ({
      click() { this.clicked = true; },
      remove() { this.removed = true; }
    }),
    body: { appendChild: link => links.push(link) }
  };
  t.after(() => {
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  });

  for (const [index, label] of ['ancienne', 'nouvelle'].entries()) {
    const content = `%PDF-1.4\n${label}`;
    const encoded = Buffer.from(content).toString('base64');
    const filename = `carte-grise-${label}-920.pdf`;
    downloadAdministrativePdf(index ? `data:application/pdf;base64,${encoded}` : encoded, filename);
    assert.equal(await blobs[index].text(), content);
    assert.equal(blobs[index].type, 'application/pdf');
    assert.equal(links[index].download, filename);
    assert.equal(links[index].href, `blob:pdf-${index + 1}`);
    assert.equal(links[index].target, '_blank');
    assert.equal(links[index].rel, 'noopener noreferrer');
    assert.equal(links[index].clicked, true);
    assert.equal(links[index].removed, true);
  }
  cleanup.forEach(callback => callback());
  assert.deepEqual(revoked, ['blob:pdf-1', 'blob:pdf-2']);

  for (const stored of ['https://example.test/cg.pdf', '/uploads/cg.pdf']) {
    downloadAdministrativePdf(stored, 'cg.pdf', 'https://api.example.test');
    assert.equal(links.at(-1).href, stored.startsWith('/') ? `https://api.example.test${stored}` : stored);
  }
  assert.equal(blobs.length, 2);
  const count = links.length;
  for (const stored of [null, '', 'not valid base64!']) {
    assert.throws(() => downloadAdministrativePdf(stored, 'cg.pdf'));
  }
  assert.equal(links.length, count);
});
