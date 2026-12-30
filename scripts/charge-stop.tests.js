const { pickChargeStop, boundFor } = require(process.argv[2]);
const assert = require('assert');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS', name); };

// A straight road north, 1 degree of latitude = 111.2 km. 300 km long.
const KM = 1 / 111.195;
const route = Array.from({ length: 301 }, (_, i) => ({ latitude: 3 + i * KM, longitude: 101.5 }));
const south = [...route].reverse();
const car = { connectorTypes: ['CCS'], batteryCapacityKwh: 60, efficiencyKwhPer100km: 15, maxChargeRateKw: 120 }; // 0.25% per km
const ch = (id, km, kw = 100, extra = {}) => ({
  id, name: id, address: '', status: 'available', coordinates: { latitude: 3 + km * KM, longitude: 101.5 + (extra.off ?? 0) * KM },
  connectors: [{ type: extra.type ?? 'CCS', powerKw: kw, count: 1 }], ...extra.set,
});
const pick = (chargers, pct = 50, r = route) => pickChargeStop(r, 300, chargers, car, pct);

t('never suggests a stop the car cannot reach', () => {
  assert.equal(pick([ch('far', 220)]), null);                 // 50% goes 200 km
  assert.equal(pick([ch('far', 220), ch('ok', 120)]).charger.id, 'ok');
});
t('keeps charge in hand at the stop and at the end', () => {
  const s = pick([ch('edge', 175), ch('ok', 120)]);           // edge: 6% left on arrival
  assert.equal(s.charger.id, 'ok');
  assert.ok(s.arriveAtStopPct >= 15 && s.arrivalPct >= 15);
  assert.equal(s.arriveAtStopPct, 20); assert.equal(s.arrivalPct, 35);
});
t('prefers a fast charger to a slow one nearer the road', () => {
  assert.equal(pick([ch('slow', 120, 22, { type: 'Type2' }), ch('fast', 118, 150, { off: 2 })]).charger.id, 'fast');
});
t('stays near the route when it can', () => {
  assert.equal(pick([ch('town', 120, 180, { off: 12 }), ch('road', 110, 50)]).charger.id, 'road');
  assert.equal(pick([ch('town', 120, 180, { off: 12 })]).charger.id, 'town');
  assert.equal(pick([ch('away', 120, 180, { off: 30 })]), null);
});
t('skips broken, restricted and wrong-plug chargers', () => {
  assert.equal(pick([ch('x', 120, 100, { set: { status: 'offline' } }), ch('[Restricted] y', 120), ch('z', 120, 50, { type: 'CHAdeMO' })]), null);
});
t('skips the rest area on the other side of the highway', () => {
  const both = [ch('R&R South Bound', 120, 180), ch('R&R Northbound', 121, 50)];
  assert.equal(pick(both).charger.id, 'R&R Northbound');
  assert.equal(pick([ch('R&R South Bound', 180, 180), ch('R&R Northbound', 181, 50)], 50, south).charger.id, 'R&R South Bound');
});
t('with a low battery, takes a stop it can just reach', () => {
  assert.equal(pick([ch('near', 20)], 12).charger.id, 'near');
  assert.equal(pick([ch('near', 40)], 12), null);
});
t('when one stop is not enough, says so honestly', () => {
  const s = pickChargeStop(route, 600, [ch('a', 20), ch('b', 60)], car, 50);  // same line, twice the road
  assert.equal(s.charger.id, 'b'); assert.ok(s.arrivalPct < 15);
});
t('reads directions in both languages', () => {
  assert.deepEqual(boundFor({ name: 'Shell Tapah', address: 'KAW R&R TAPAH (ARAH SELATAN)' }), [-1, 0]);
  assert.deepEqual(boundFor({ name: 'R&R Ajil Eastbound', address: '' }), [0, 1]);
  assert.equal(boundFor({ name: 'Mid Valley', address: 'Kuala Lumpur' }), null);
});
console.log(`${n} passed`);
