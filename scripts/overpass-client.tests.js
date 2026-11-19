#!/usr/bin/env node
/**
 * Behaviour tests for src/core/services/overpassClient.ts (cache, retry, mirror rotation,
 * Retry-After, stale-on-error, in-flight de-duplication, request spacing).
 *
 * The client has no React Native imports, so it is compiled with tsc into a temp folder and run
 * in plain node against a simulated flaky server. No network, no test framework.
 *
 * Usage:  npm run test:overpass
 */
const assert = require('assert');
const path = require('path');
const { createOverpassClient, gridKey } = require(path.join(process.argv[2], 'overpassClient.js'));

function mkRes(status, body, headers = {}) {
  return { ok: status >= 200 && status < 300, status, headers: { get: k => headers[k.toLowerCase()] ?? null }, json: async () => body };
}
function harness(script, extra = {}) {
  let t = 1_000_000; const sleeps = []; const calls = []; const store = new Map();
  const client = createOverpassClient({
    endpoints: ['https://a.example/i', 'https://b.example/i', 'https://c.example/i'],
    fetchImpl: async (url) => { calls.push(url); const step = script.shift(); if (step instanceof Error) throw step; return step; },
    storage: { getItem: async k => store.get(k) ?? null, setItem: async (k, v) => { store.set(k, v); } },
    now: () => t, sleep: async ms => { sleeps.push(ms); t += ms; }, ...extra,
  });
  return { client, calls, sleeps, store, advance: ms => { t += ms; } };
}
const ok = els => mkRes(200, { elements: els });
const results = [];
async function test(name, fn) { try { await fn(); results.push(['PASS', name]); } catch (e) { results.push(['FAIL', name + ' :: ' + e.message]); } }

(async () => {
  await test('serves from network, then from cache with no second request', async () => {
    const h = harness([ok([{ id: 1 }])]);
    assert.deepStrictEqual(await h.client.query('q', 'k'), [{ id: 1 }]);
    assert.deepStrictEqual(await h.client.query('q', 'k'), [{ id: 1 }]);
    assert.strictEqual(h.calls.length, 1);
  });
  await test('429 on the primary retries on the mirror and succeeds', async () => {
    const h = harness([mkRes(429, {}), ok([{ id: 2 }])]);
    assert.deepStrictEqual(await h.client.query('q', 'k2'), [{ id: 2 }]);
    assert.deepStrictEqual(h.calls, ['https://a.example/i', 'https://b.example/i']);
  });
  await test('Retry-After is honoured (capped at 5 s)', async () => {
    const h = harness([mkRes(429, {}, { 'retry-after': '3' }), mkRes(503, {}, { 'retry-after': '99' }), ok([])]);
    await h.client.query('q', 'k3');
    assert.ok(h.sleeps.includes(3000), 'sleeps ' + h.sleeps);
    assert.ok(h.sleeps.includes(5000), 'sleeps ' + h.sleeps);
  });
  await test('network errors and 502/504 are retried', async () => {
    const h = harness([new Error('Network request failed'), mkRes(502, {}), mkRes(504, {}), ok([{ id: 4 }])]);
    assert.deepStrictEqual(await h.client.query('q', 'k4'), [{ id: 4 }]);
    assert.strictEqual(h.calls.length, 4);
  });
  await test('a 400 (bad query) is not retried', async () => {
    const h = harness([mkRes(400, {})]);
    await assert.rejects(h.client.query('q', 'k5'), /Overpass 400/);
    assert.strictEqual(h.calls.length, 1);
  });
  await test('all attempts fail with no cache -> throws', async () => {
    const h = harness([mkRes(429, {}), mkRes(429, {}), mkRes(429, {}), mkRes(429, {})]);
    await assert.rejects(h.client.query('q', 'k6'), /Overpass 429/);
    assert.strictEqual(h.calls.length, 4);
  });
  await test('all attempts fail but an old cached answer exists -> serves stale', async () => {
    const h = harness([ok([{ id: 7 }]), mkRes(429, {}), mkRes(429, {}), mkRes(429, {}), mkRes(429, {})]);
    await h.client.query('q', 'k7');
    h.advance(7 * 60 * 60 * 1000);                       // older than freshMs (6 h)
    assert.deepStrictEqual(await h.client.query('q', 'k7'), [{ id: 7 }]);
    assert.strictEqual(h.calls.length, 5);
  });
  await test('cache survives an app restart (persisted storage)', async () => {
    const h = harness([ok([{ id: 8 }])]);
    await h.client.query('q', 'k8');
    h.client._memory.clear();                            // simulate a new process
    assert.deepStrictEqual(await h.client.query('q', 'k8'), [{ id: 8 }]);
    assert.strictEqual(h.calls.length, 1);
  });
  await test('identical in-flight requests share one network call', async () => {
    const h = harness([ok([{ id: 9 }])]);
    const [a, b] = await Promise.all([h.client.query('q', 'k9'), h.client.query('q', 'k9')]);
    assert.deepStrictEqual(a, b);
    assert.strictEqual(h.calls.length, 1);
  });
  await test('different queries are spaced by the minimum gap', async () => {
    const h = harness([ok([]), ok([])]);
    await Promise.all([h.client.query('q1', 'ka'), h.client.query('q2', 'kb')]);
    assert.ok(h.sleeps.some(ms => ms > 0 && ms <= 1000), 'sleeps ' + h.sleeps);
  });

  await test('remembers the endpoint that worked and starts there next time', async () => {
    const h = harness([mkRes(502, {}), ok([{ id: 1 }]), ok([{ id: 2 }])]);
    await h.client.query('q', 'kp1');                    // a fails, b works
    await h.client.query('q', 'kp2');                    // starts at b
    assert.deepStrictEqual(h.calls, ['https://a.example/i', 'https://b.example/i', 'https://b.example/i']);
  });
  await test('identifying headers are sent', async () => {
    let seen;
    const h = harness([ok([])], { headers: { 'User-Agent': 'PlugOut/1.0' }, fetchImpl: async (u, init) => { seen = init.headers; return ok([]); } });
    await h.client.query('q', 'kh');
    assert.strictEqual(seen['User-Agent'], 'PlugOut/1.0');
    assert.strictEqual(seen['Content-Type'], 'application/x-www-form-urlencoded');
  });
  await test('gridKey groups positions within ~2 km', () => {
    assert.strictEqual(gridKey('w', 3.1390, 101.6869, 10000), gridKey('w', 3.1450, 101.6805, 10000));
    assert.notStrictEqual(gridKey('w', 3.1390, 101.6869, 10000), gridKey('w', 3.2200, 101.6869, 10000));
    assert.notStrictEqual(gridKey('w', 3.139, 101.687, 10000), gridKey('t', 3.139, 101.687, 10000));
  });
  for (const [s, n] of results) console.log(s, n);
  process.exit(results.some(r => r[0] === 'FAIL') ? 1 : 0);
})();
