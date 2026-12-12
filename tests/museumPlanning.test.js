import assert from 'node:assert/strict';
import test from 'node:test';
import { mondayOf, shiftDate, onPlanningDate, planningInput, planningMinutes, planningTimes, planningTextColor, planningCopies } from '../src/lib/museumPlanning.js';

test('weekly navigation handles Sunday, year boundaries and daylight saving changes', () => {
  assert.equal(mondayOf('2027-01-03'), '2026-12-28');
  assert.equal(shiftDate('2026-03-23', 7), '2026-03-30');
  assert.equal(shiftDate('2026-10-19', 7), '2026-10-26');
});

test('copying a cell preserves split shifts and labels but not source identity or recurrence', () => {
  const blocks = [
    { id: 'legacy', personnel: 'Source', jour: 'Lundi', horaire: '9h00-12h00', tache: 'Accueil', zone: 'Hall' },
    { id: 'weekly', personnel: 'Source', date: '2026-12-07', recurring: true, until: '2026-12-31', start: '13:00', end: '17:00', labelId: 'label-id', zone: 'Atelier' }
  ];
  const before = structuredClone(blocks);
  const copies = planningCopies(blocks, 'Destination', ['2026-12-16', '2026-12-15', '2026-12-15']);
  assert.equal(copies.length, 4);
  assert.deepEqual(copies.map(item => item.date), ['2026-12-15', '2026-12-15', '2026-12-16', '2026-12-16']);
  assert.equal(copies[0].jour, 'Mardi');
  assert.equal(copies[0].horaire, '09:00-12:00');
  assert.equal(copies[1].labelId, 'label-id');
  assert.equal(copies[1].zone, 'Atelier');
  for (const copy of copies) {
    assert.equal(copy.id, undefined);
    assert.equal(copy.personnel, 'Destination');
    assert.equal(copy.recurring, false);
    assert.equal(copy.until, '');
    assert.equal(onPlanningDate(copy, shiftDate(copy.date, 7)), false);
  }
  assert.deepEqual(blocks, before);
});

test('copy preparation rejects incomplete cells and invalid destinations before saving anything', () => {
  const block = { horaire: '09:00-12:00', tache: 'Accueil' };
  for (const [blocks, person, dates] of [
    [[], 'Test', ['2026-12-15']], [[block], 'Test', []],
    [[block], '', ['2026-12-15']], [[block], 'Test', ['2026-02-30']],
    [[block, { ...block, horaire: 'à préciser' }], 'Test', ['2026-12-15']]
  ]) assert.throws(() => planningCopies(blocks, person, dates));
});
test('dated and recurring blocks appear only on intended days and within bounds', () => {
  const item = { date: '2026-12-07', recurring: true, until: '2026-12-21' };
  assert.equal(onPlanningDate(item, '2026-12-14'), true);
  assert.equal(onPlanningDate(item, '2026-12-21'), true);
  for (const date of ['2026-11-30', '2026-12-15', '2026-12-28']) assert.equal(onPlanningDate(item, date), false);
  assert.equal(onPlanningDate({ ...item, recurring: false }, '2026-12-14'), false);
  assert.equal(onPlanningDate({ jour: 'Lundi' }, '2026-11-30'), true);
});
test('editing legacy recurring entries retains earlier occurrences and stored details', () => {
  const form = { id: 'db-id', personnel: 'Test', tache: 'Accueil', zone: 'Hall', date: '2026-12-14', start: '09:00', end: '12:00', recurring: true, legacyRecurring: true };
  const saved = planningInput(form);
  assert.equal(saved.id, undefined);
  assert.equal(saved.date, undefined);
  assert.equal(saved.zone, 'Hall');
  assert.equal(saved.horaire, '09:00-12:00');
  assert.equal(onPlanningDate(saved, '2026-11-30'), true);
  const dated = planningInput({ ...form, recurring: false });
  assert.equal(dated.date, '2026-12-14');
});
test('split shifts retain pause duration and invalid times cannot be saved', () => {
  assert.deepEqual(planningTimes({ horaire: '9h00-12h30' }), { start: '09:00', end: '12:30' });
  assert.equal(planningMinutes({ horaire: '09:00-12:00' }) + planningMinutes({ horaire: '13:00-17:00' }), 420);
  assert.equal(planningMinutes({ horaire: 'à préciser' }), 0);
  for (const horaire of ['25:00-27:00', '09:00-12:75', '17:00-09:00']) assert.equal(planningMinutes({ horaire }), 0);
  const form = { personnel: 'Test', tache: 'Atelier', date: '2026-12-12', start: '09:00', end: '12:00' };
  for (const patch of [{ end: '08:00' }, { end: '25:00' }, { end: '12:75' }, { date: '2026-02-30' }, { personnel: '' }, { recurring: true, until: '2026-12-01' }]) assert.throws(() => planningInput({ ...form, ...patch }));
  assert.equal(planningTextColor('#ffff00'), '#000000');
  assert.equal(planningTextColor('#111111'), '#ffffff');
});
