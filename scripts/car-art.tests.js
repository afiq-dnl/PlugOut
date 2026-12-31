#!/usr/bin/env node
// Every brand has a logo, every model has a photo, and every photo is credited. No framework.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { MALAYSIAN_EVS } = require(process.argv[2]);
const root = path.resolve(__dirname, '..');
const art = fs.readFileSync(path.join(root, 'src/core/data/carArt.ts'), 'utf8');
let n = 0;
const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

const block = (from) => { const i = art.indexOf(from); return art.slice(i, art.indexOf('\n};', i)); };
const logos = block('BRAND_LOGOS');
const photos = Object.fromEntries([...block('CAR_PHOTOS').matchAll(/\n  '([^']+)': \{\n([\s\S]*?)\n  \},/g)]
  .map(([, make, body]) => [make, Object.fromEntries([...body.matchAll(/'([^']+)': require\('([^']+)'\)/g)].map(m => [m[1], m[2]]))]));

test('every brand has a logo file', () => {
  for (const b of MALAYSIAN_EVS) {
    const m = logos.match(new RegExp(`'${b.make}': require\\('([^']+)'\\)`));
    assert(m && fs.existsSync(path.join(root, 'src/core/data', m[1])), `${b.make} has no logo`);
  }
});
test('every model has a photo file', () => {
  for (const b of MALAYSIAN_EVS) for (const m of b.models) {
    const p = photos[b.make]?.[m.model];
    assert(p && fs.existsSync(path.join(root, 'src/core/data', p)), `${b.make} ${m.model} has no photo`);
  }
});
test('every photo is credited, and no photo file is unused', () => {
  const used = new Set(Object.values(photos).flatMap(x => Object.values(x)).map(p => path.basename(p, '.webp')));
  const credited = new Set([...art.matchAll(/ \}, \/\/ (\S+)/g)].map(m => m[1]));
  const files = new Set(fs.readdirSync(path.join(root, 'assets/cars')).filter(f => f.endsWith('.webp')).map(f => path.basename(f, '.webp')));
  assert.deepStrictEqual([...credited].sort(), [...used].sort());
  assert.deepStrictEqual([...files].sort(), [...used].sort());
});
console.log(`${n} passed`);
