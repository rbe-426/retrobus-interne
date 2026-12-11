import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readAdministrativePdf, insuranceFormValues, insuranceStatus } from '../src/lib/administrativeDocuments.js';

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
