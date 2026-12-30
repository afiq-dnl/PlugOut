#!/usr/bin/env node
// Tests for src/core/utils/chargers.ts. No framework.
const assert = require('assert');
const { fitsCar, topPowerKw, minutesTo80, tidyAddress, nameMatches, groupPlugs, isRestricted, placeName, fmtKm, fmtMin } = require(process.argv[2]);
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const car = { connectorTypes: ['CCS'], batteryCapacityKwh: 60, maxChargeRateKw: 100 };
const st = (...c) => ({ connectors: c.map(([type, powerKw]) => ({ type, powerKw, status: 'unknown', count: 1 })) });

test('a CCS car fits CCS and Type 2, not CHAdeMO', () => {
  assert.strictEqual(fitsCar(st(['CCS', 50]), car), true);
  assert.strictEqual(fitsCar(st(['Type2', 22]), car), true);
  assert.strictEqual(fitsCar(st(['CHAdeMO', 50]), car), false);
});
test('unknown stays unknown', () => {
  assert.strictEqual(fitsCar(st(), car), null);
  assert.strictEqual(fitsCar(st(['Other', 0]), car), null);
  assert.strictEqual(fitsCar(st(['CCS', 50]), null), null);
});
test('speed counts only the plugs the car can use', () => {
  assert.strictEqual(topPowerKw(st(['CHAdeMO', 50], ['Type2', 22]), car), 22);
  assert.strictEqual(topPowerKw(st(['CCS', 0]), car), 0);
});
test('time to 80%', () => {
  assert.strictEqual(minutesTo80(st(['CCS', 180]), car, 20), 29);   // 36 kWh at 75 kW
  assert.strictEqual(minutesTo80(st(['Type2', 22]), car, 20), 196); // held to 11 kW by the car
  assert.strictEqual(minutesTo80(st(['CCS', 180]), car, 90), 0);
  assert.strictEqual(minutesTo80(st(['CCS', 0]), car, 20), null);
  assert.strictEqual(minutesTo80(st(['CHAdeMO', 50]), car, 20), null);
});
test('addresses lose repeats', () => {
  assert.strictEqual(tidyAddress('Lot Lot 241, Kuala Lumpur, Kuala Lumpur'), 'Lot 241, Kuala Lumpur');
  assert.strictEqual(tidyAddress('Jalan Ampang, , 50450'), 'Jalan Ampang, 50450');
});
test('units', () => {
  assert.strictEqual(fmtMin(20), '20 min'); assert.strictEqual(fmtMin(65), '1 h 5 min'); assert.strictEqual(fmtMin(120), '2 h');
  assert.strictEqual(fmtKm(0.42), '420 m'); assert.strictEqual(fmtKm(3.14), '3.1 km'); assert.strictEqual(fmtKm(24.6), '25 km'); assert.strictEqual(fmtKm(0.998), '1.0 km');
});
test('search matches the start of words', () => {
  assert.strictEqual(nameMatches('Sunway Pyramid', 'mid'), false);
  assert.strictEqual(nameMatches('GENTARI @ MID VALLEY', 'mid val'), true);
  assert.strictEqual(nameMatches('GENTARI @ SURIA KLCC', 'klcc gentari'), true);
  assert.strictEqual(nameMatches('Suria KLCC', '  '), false);
});
test('tags in names', () => {
  assert.strictEqual(placeName({ name: '[Restricted] Q SENTRAL (Commercial)' }), 'Q SENTRAL (Commercial)');
  assert.strictEqual(placeName({ name: 'QuickCharge | Main Place Mall [50kW DC]' }), 'QuickCharge | Main Place Mall');
  assert.strictEqual(placeName({ name: '[Public]' }), '[Public]');
  assert.strictEqual(isRestricted({ name: '[Restricted] Q SENTRAL' }), true);
  assert.strictEqual(isRestricted({ name: '[Public] SUNWAY PYRAMID' }), false);
});
test('same plugs are counted together', () => {
  const plugs = [{ type: 'Type2', powerKw: 22, count: 1 }, { type: 'Type2', powerKw: 22, count: 2 }, { type: 'CCS', powerKw: 50, count: 1 }];
  assert.deepStrictEqual(groupPlugs(plugs).map(p => p.count), [3, 1]);
  assert.strictEqual(plugs[0].count, 1);
});
console.log(`${n} passed`);
