#!/usr/bin/env node
// Tests for src/core/utils/savedPlaces.ts. No framework.
const assert = require('assert');
const { change, sync, sortPlaces, chargerSaveId } = require(process.argv[2]);
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log('ok  ' + name); };
const at = { latitude: 3.1, longitude: 101.7 };
const place = (id, kind = 'place', name = id) => ({ id, kind, name, coordinates: at });
const put = p => ({ type: 'put', place: p });
const del = id => ({ type: 'del', id });
const phone = (s = { places: [], pending: [] }) => ({ s, get() { return this.s; }, set(x) { this.s = { ...this.s, ...x }; } });
const account = (rows = []) => {
  const db = new Map(rows.map(r => [r.id, r]));
  return { db, down: false, calls: [],
    async put(p) { if (this.down) throw new Error('offline'); this.calls.push('put ' + p.id); db.set(p.id, p); },
    async del(id) { if (this.down) throw new Error('offline'); this.calls.push('del ' + id); db.delete(id); },
    async list() { if (this.down) throw new Error('offline'); return [...db.values()]; } };
};
const run = (ph, acc) => sync(() => ph.get(), x => ph.set(x), acc);

(async () => {
  await test('saving shows at once and is queued', () => {
    const s = change({ places: [], pending: [] }, put(place('home', 'home')));
    assert.deepStrictEqual([s.places.length, s.pending.length], [1, 1]);
  });
  await test('setting Home again replaces it and keeps one queued change', () => {
    let s = change({ places: [], pending: [] }, put(place('home', 'home', 'Old')));
    s = change(s, put(place('home', 'home', 'New')));
    assert.deepStrictEqual([s.places.map(p => p.name), s.pending.length], [['New'], 1]);
  });
  await test('without internet everything stays on the phone, and is sent later', async () => {
    const ph = phone(change({ places: [], pending: [] }, put(place('a')))), acc = account([place('b')]);
    acc.down = true;
    assert.strictEqual(await run(ph, acc), false);
    assert.deepStrictEqual([ph.s.places.map(p => p.id), ph.s.pending.length], [['a'], 1]);
    acc.down = false;
    assert.strictEqual(await run(ph, acc), true);
    assert.deepStrictEqual([ph.s.places.map(p => p.id).sort(), ph.s.pending.length], [['a', 'b'], 0]);
  });
  await test('a new phone gets the list from the account', async () => {
    const ph = phone(); await run(ph, account([place('home', 'home'), place(chargerSaveId('9'), 'charger')]));
    assert.strictEqual(ph.s.places.length, 2);
  });
  await test('removed offline is removed from the account, and does not come back', async () => {
    const ph = phone(change({ places: [place('a')], pending: [] }, del('a'))), acc = account([place('a')]);
    await run(ph, acc);
    assert.deepStrictEqual([ph.s.places.length, acc.db.size], [0, 0]);
  });
  await test('something saved while the list loads is not lost', async () => {
    const ph = phone(), acc = account([place('b')]), list = acc.list.bind(acc);
    acc.list = async () => { const r = await list(); ph.set(change(ph.s, put(place('late')))); return r; };
    await run(ph, acc);
    assert(ph.s.places.some(p => p.id === 'late') && ph.s.pending.length === 1);
  });
  await test('changed while it was being sent: the newer version is sent too', async () => {
    const ph = phone(change({ places: [], pending: [] }, put(place('a', 'place', 'one')))), acc = account(), send = acc.put.bind(acc);
    let first = true;
    acc.put = async p => { await send(p); if (first) { first = false; ph.set(change(ph.s, put(place('a', 'place', 'two')))); } };
    await run(ph, acc);
    assert.deepStrictEqual([acc.db.get('a').name, ph.s.places[0].name, ph.s.pending.length], ['two', 'two', 0]);
  });
  await test('a change the database refuses does not block the next one', async () => {
    let s = change({ places: [], pending: [] }, put(place('bad'))); s = change(s, put(place('good')));
    const ph = phone(s), acc = account(), send = acc.put.bind(acc);
    acc.put = async p => { if (p.id === 'bad') throw Object.assign(new Error('check'), { code: '23514' }); return send(p); };
    assert.strictEqual(await run(ph, acc), true);
    assert.deepStrictEqual(ph.s.places.map(p => p.id), ['good']);
  });
  await test('if the table is not there yet, nothing is lost', async () => {
    const ph = phone(change({ places: [], pending: [] }, put(place('a')))), acc = account();
    acc.put = async () => { throw Object.assign(new Error('no table'), { code: 'PGRST205' }); };
    await run(ph, acc);
    assert.deepStrictEqual([ph.s.places.length, ph.s.pending.length], [1, 1]);
  });
  await test('Home and Work come first, chargers are listed apart', () => {
    assert.deepStrictEqual(sortPlaces([place('gym'), place('c', 'charger'), place('work', 'work'), place('home', 'home')]).map(p => p.id), ['home', 'work', 'gym']);
  });
  console.log(`${n} passed`);
})().catch(e => { console.error(e); process.exit(1); });
