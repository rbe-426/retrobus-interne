import assert from 'node:assert/strict';
import test from 'node:test';
import { getVehicleFuelLevel, planFuel } from '../src/lib/fuelPlanning.js';

const base = { tankCapacity: 300, consumption: 30, distanceKm: 250, startingFuelPercent: 50 };

test('exactly one quarter left is sufficient, anything below requires a top-up', () => {
  const result = planFuel(base);
  assert.equal(result.availableLiters, 150);
  assert.equal(result.consumedLiters, 75);
  assert.equal(result.remainingLiters, 75);
  assert.equal(result.remainingPercent, 25);
  assert.equal(result.sufficient, true);
  assert.equal(result.litersToAdd, 0);
  const longer = planFuel({ ...base, distanceKm: 251 });
  assert.equal(longer.sufficient, false);
  assert.ok(Math.abs(longer.litersToAdd - 0.3) < 1e-10);
});

test('a top-up restores the reserve without exceeding tank capacity', () => {
  const result = planFuel({ ...base, distanceKm: 400 });
  assert.equal(result.remainingLiters, 30);
  assert.equal(result.litersToAdd, 45);
  assert.equal(result.beforeDepartureLiters, 45);
  assert.equal(result.enRouteLiters, 0);
});

test('long journeys require refuelling en route, not an impossible overfilled tank', () => {
  const result = planFuel({ ...base, distanceKm: 1000 });
  assert.equal(result.remainingLiters, -150);
  assert.equal(result.litersToAdd, 225);
  assert.equal(result.beforeDepartureLiters, 150);
  assert.equal(result.enRouteLiters, 75);
  assert.equal(result.safeRangeKm, 250);
});

test('an empty tank is known, but a missing reading or distance must not imply zero', () => {
  assert.equal(getVehicleFuelLevel({ fuel: 0 }), 0);
  assert.equal(getVehicleFuelLevel({}), null);
  assert.equal(getVehicleFuelLevel({ fuel: '' }), null);
  assert.equal(planFuel({ ...base, startingFuelPercent: 0, distanceKm: 0 }).litersToAdd, 75);
  for (const patch of [
    { startingFuelPercent: null }, { startingFuelPercent: '' }, { startingFuelPercent: 101 },
    { startingFuelPercent: false }, { distanceKm: null }, { distanceKm: -1 },
    { tankCapacity: 0 }, { consumption: 0 }, { consumption: Infinity }
  ]) assert.equal(planFuel({ ...base, ...patch }), null);
});

test('the total supplied distance is used once, including any computed return leg', () => {
  assert.equal(planFuel({ ...base, distanceKm: 500, roundTrip: true }).consumedLiters, 150);
});
