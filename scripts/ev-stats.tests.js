#!/usr/bin/env node
// Tests for src/core/utils/evStats.ts. No framework.
const assert = require('assert');
const { computeDrivingStats, isPlausibleDistance } = require(process.argv[2]);
const K = { petrolRmPerLitre: 2.05, petrolLPer100Km: 8, petrolCo2KgPerLitre: 2.31, gridCo2KgPerKwh: 0.549 };
const near = (a, b, tol = 0.05) => assert(Math.abs(a - b) <= tol, `${a} is not close to ${b}`);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

test('the 307% case: 44 kWh against 33 km is ignored and estimated from the rating', () => {
  const r = computeDrivingStats([{ kwhAdded: 24, distanceKm: 18 }, { kwhAdded: 20, distanceKm: 15 }], 19.3, K);
  assert.strictEqual(r.actualKwhPerKm, null);
  assert.strictEqual(r.ignoredDistanceCount, 2);
  assert.strictEqual(r.distanceIsEstimated, true);
  near(r.totalDistKm, 227.98);
  near(r.iceCost, 37.39);
});
test('CO2 avoided is petrol minus grid, not the grid emissions', () => {
  const r = computeDrivingStats([{ kwhAdded: 44 }], 19.3, K);
  near(r.evCo2, 24.16);
  near(r.co2AvoidedKg, 42.13 - 24.16);
});
test('a believable distance is used', () => {
  const r = computeDrivingStats([{ kwhAdded: 20, distanceKm: 100 }], 19.3, K);
  near(r.actualKwhPerKm, 0.2, 1e-9);
  assert.strictEqual(r.distanceIsEstimated, false);
  assert.strictEqual(r.ignoredDistanceCount, 0);
});
test('one bad entry does not spoil a good one', () => {
  const r = computeDrivingStats([{ kwhAdded: 20, distanceKm: 100 }, { kwhAdded: 24, distanceKm: 18 }], 19.3, K);
  near(r.actualKwhPerKm, 0.2, 1e-9);
  near(r.totalDistKm, 220);
  assert.strictEqual(r.ignoredDistanceCount, 1);
});
test('no vehicle and no distance: nothing to compare', () => {
  const r = computeDrivingStats([{ kwhAdded: 20 }], null, K);
  assert.strictEqual(r.totalDistKm, null);
  assert.strictEqual(r.co2AvoidedKg, null);
});
test('no sessions', () => assert.strictEqual(computeDrivingStats([], 19.3, K).totalDistKm, null));
test('plausibility allows hard and gentle driving, rejects typos', () => {
  assert(isPlausibleDistance(30, 100, 19.3));
  assert(isPlausibleDistance(12, 100, 19.3));
  assert(!isPlausibleDistance(20, 1000, 19.3));
  assert(!isPlausibleDistance(24, 18, null));
});
console.log(`${n} passed`);
