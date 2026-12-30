#!/usr/bin/env node
// Behaviour tests for src/core/services/chargerSync.ts (cache, refresh cadence, change detection,
// failure backoff, background pause). Fake clock and timers, no network, no framework.
const assert = require('assert');
const { createChargerSync, chargerSignature } = require(process.argv[2]);

const MIN = 60 * 1000;
const charger = (id, status = 'available') => ({
  id, name: id, coordinates: { latitude: 3, longitude: 101 }, address: '', status,
  connectors: [{ id: id + '-0', type: 'CCS', powerKw: 50, status: 'available', count: 1 }],
  lastUpdated: 'x', source: 'ocm',
});
const LIST = [charger('a'), charger('b')];

function harness({ fetches = [], cache, foreground = true } = {}) {
  let t = 10_000_000;
  const timers = [];
  const store = new Map();
  if (cache !== undefined) store.set('@plugout_chargers_v1', typeof cache === 'string' ? cache : JSON.stringify(cache));
  const calls = { fetch: 0, onChargers: [] };
  const state = { foreground };
  const sync = createChargerSync({
    fetchChargers: async () => { calls.fetch++; const step = fetches.shift(); if (step instanceof Error) throw step; return step; },
    onChargers: (c) => calls.onChargers.push(c),
    storage: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } },
    now: () => t,
    setTimer: (fn, ms) => { const h = { fn, at: t + ms, live: true }; timers.push(h); return h; },
    clearTimer: (h) => { h.live = false; },
    isForeground: () => state.foreground,
  });
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); await new Promise(r => setImmediate(r)); };
  const advance = async (ms) => {
    const target = t + ms;
    for (;;) {
      const due = timers.filter(x => x.live && x.at <= target).sort((a, b) => a.at - b.at)[0];
      if (!due) break;
      t = due.at; due.live = false; due.fn(); await flush();
    }
    t = target; await flush();
  };
  const nextTimerIn = () => { const l = timers.filter(x => x.live).sort((a, b) => a.at - b.at)[0]; return l ? l.at - t : null; };
  return { sync, calls, store, state, advance, flush, nextTimerIn, setNow: v => { t = v; }, now: () => t };
}

const results = [];
async function test(name, fn) { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ' :: ' + e.message]); } }

(async () => {
  await test('no cache: downloads at once, updates the store once, saves the cache', async () => {
    const h = harness({ fetches: [LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.fetch, 1);
    assert.strictEqual(h.calls.onChargers.length, 1);
    assert.ok(JSON.parse(h.store.get('@plugout_chargers_v1')).chargers.length === 2);
  });

  await test('fresh cache: shown immediately, NO download, next one in ~15 min minus its age', async () => {
    const h = harness({ cache: { at: 10_000_000 - 5 * MIN, chargers: LIST }, fetches: [LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.fetch, 0);
    assert.strictEqual(h.calls.onChargers.length, 1);
    assert.strictEqual(h.nextTimerIn(), 10 * MIN);
    await h.advance(10 * MIN);
    assert.strictEqual(h.calls.fetch, 1);
  });

  await test('stale cache: shown immediately, then refreshed', async () => {
    const newer = [charger('a'), charger('b'), charger('c')];
    const h = harness({ cache: { at: 10_000_000 - 20 * MIN, chargers: LIST }, fetches: [newer] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.fetch, 1);
    assert.strictEqual(h.calls.onChargers.length, 2);
    assert.strictEqual(h.calls.onChargers[1].length, 3);
  });

  await test('after a download the next one is 15 minutes away (not 60 s)', async () => {
    const h = harness({ fetches: [LIST, LIST] });
    await h.sync.start(); await h.flush();
    await h.advance(14 * MIN);
    assert.strictEqual(h.calls.fetch, 1);
    await h.advance(1 * MIN + 1);
    assert.strictEqual(h.calls.fetch, 2);
  });

  await test('unchanged data does not touch the store again, but refreshes the cache age', async () => {
    const h = harness({ fetches: [LIST, LIST] });
    await h.sync.start(); await h.flush();
    const at1 = JSON.parse(h.store.get('@plugout_chargers_v1')).at;
    await h.advance(15 * MIN + 1);
    assert.strictEqual(h.calls.fetch, 2);
    assert.strictEqual(h.calls.onChargers.length, 1);
    assert.ok(JSON.parse(h.store.get('@plugout_chargers_v1')).at > at1);
  });

  await test('a changed status does update the store', async () => {
    const h = harness({ fetches: [LIST, [charger('a', 'offline'), charger('b')]] });
    await h.sync.start(); await h.flush();
    await h.advance(15 * MIN + 1);
    assert.strictEqual(h.calls.onChargers.length, 2);
  });

  await test('failures and empty lists never replace data; retries back off 2, 4, 8 min, capped at 15', async () => {
    const h = harness({ fetches: [LIST, new Error('offline'), [], new Error('x'), new Error('y'), new Error('z'), LIST] });
    await h.sync.start(); await h.flush();                 // success
    await h.advance(15 * MIN);                             // failure #1
    assert.strictEqual(h.nextTimerIn(), 2 * MIN);
    await h.advance(2 * MIN);                              // empty list = failure #2
    assert.strictEqual(h.nextTimerIn(), 4 * MIN);
    await h.advance(4 * MIN);                              // failure #3
    assert.strictEqual(h.nextTimerIn(), 8 * MIN);
    await h.advance(8 * MIN);                              // failure #4 -> 16 min capped to 15
    assert.strictEqual(h.nextTimerIn(), 15 * MIN);
    assert.strictEqual(h.calls.onChargers.length, 1, 'store was only set once');
  });

  await test('no polling in the background; catches up when the app is foregrounded', async () => {
    const h = harness({ fetches: [LIST, [charger('a'), charger('b'), charger('c')]] });
    await h.sync.start(); await h.flush();
    h.state.foreground = false;
    await h.advance(60 * MIN);
    assert.strictEqual(h.calls.fetch, 1);
    h.state.foreground = true;
    h.sync.onForeground(); await h.flush();
    assert.strictEqual(h.calls.fetch, 2);
  });

  await test('foregrounding while the list is still fresh does nothing', async () => {
    const h = harness({ fetches: [LIST, LIST] });
    await h.sync.start(); await h.flush();
    await h.advance(3 * MIN);
    h.sync.onForeground(); await h.flush();
    assert.strictEqual(h.calls.fetch, 1);
  });

  await test('concurrent refresh calls share one download', async () => {
    const h = harness({ fetches: [LIST, LIST] });
    await h.sync.start(); await h.flush();
    await Promise.all([h.sync.refresh(), h.sync.refresh(), h.sync.refresh()]);
    assert.strictEqual(h.calls.fetch, 2);
  });

  const google = [{ ...charger('g'), source: 'google' }];

  await test('Google alone never replaces the full list, on the map or on disk', async () => {
    const h = harness({ cache: { at: 10_000_000 - 20 * MIN, chargers: LIST }, fetches: [google, LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.onChargers.length, 1);
    assert.strictEqual(JSON.parse(h.store.get('@plugout_chargers_v1')).chargers.length, 2);
    assert.strictEqual(h.nextTimerIn(), 2 * MIN);
  });

  await test('Google alone is shown when there is nothing else, then replaced by the full list', async () => {
    const h = harness({ fetches: [google, LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.onChargers[0].length, 1);
    assert.strictEqual(h.store.has('@plugout_chargers_v1'), false);
    await h.advance(2 * MIN);
    assert.strictEqual(h.calls.onChargers[1].length, 2);
    assert.strictEqual(JSON.parse(h.store.get('@plugout_chargers_v1')).chargers.length, 2);
  });

  await test('a saved Google-only list from an older version is downloaded again at once', async () => {
    const h = harness({ cache: { at: 10_000_000 - MIN, chargers: google }, fetches: [LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.fetch, 1);
    assert.strictEqual(h.calls.onChargers[0].length, 2);
  });

  await test('a corrupt cache is ignored', async () => {
    const h = harness({ cache: '{not json', fetches: [LIST] });
    await h.sync.start(); await h.flush();
    assert.strictEqual(h.calls.fetch, 1);
    assert.strictEqual(h.calls.onChargers.length, 1);
  });

  await test('stop() cancels the schedule and ignores late results', async () => {
    const h = harness({ fetches: [LIST, LIST] });
    await h.sync.start(); await h.flush();
    h.sync.stop();
    await h.advance(60 * MIN);
    assert.strictEqual(h.calls.fetch, 1);
  });

  await test('signature ignores timestamps but notices real changes', () => {
    const a = [{ ...charger('a'), lastUpdated: '1' }];
    const b = [{ ...charger('a'), lastUpdated: '2' }];
    assert.strictEqual(chargerSignature(a), chargerSignature(b));
    assert.notStrictEqual(chargerSignature(a), chargerSignature([charger('a', 'offline')]));
    assert.notStrictEqual(chargerSignature(a), chargerSignature([charger('a'), charger('b')]));
  });

  for (const [s, n] of results) console.log(s, n);
  process.exit(results.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
