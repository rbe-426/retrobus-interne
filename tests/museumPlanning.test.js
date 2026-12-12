import assert from 'node:assert/strict';
import test from 'node:test';
import { mondayOf, shiftDate, onPlanningDate, planningInput, planningMinutes, planningTimes, planningTextColor } from '../src/lib/museumPlanning.js';

test('weekly navigation handles Sunday, year boundaries and daylight saving changes', () => {
  assert.equal(mondayOf('2027-01-03'), '2026-12-28');
  assert.equal(shiftDate('2026-03-23', 7), '2026-03-30');
  assert.equal(shiftDate('2026-10-19', 7), '2026-10-26');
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
