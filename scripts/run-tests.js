#!/usr/bin/env node
/**
 * Test runner for the pure (no React Native) service modules.
 * Compiles each module with tsc into a temp folder, then runs its tests in plain node.
 *
 *   npm test                 run everything
 *   npm run test:overpass    one suite (overpass | chargers | chargerinfo | chargestop | carart | saved | evstats)
 */
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const SUITES = {
  overpass: { src: 'src/core/services/overpassClient.ts', out: 'overpassClient.js', tests: 'overpass-client.tests.js' },
  chargers: { src: 'src/core/services/chargerSync.ts',    out: 'chargerSync.js',    tests: 'charger-sync.tests.js' },
  chargerinfo: { src: 'src/core/utils/chargers.ts',      out: 'chargers.js',       tests: 'charger-info.tests.js' },
  chargestop: { src: 'src/core/utils/chargeStop.ts',    out: 'chargeStop.js',     tests: 'charge-stop.tests.js' },
  carart:   { src: 'src/core/data/malaysianEVs.ts',      out: 'malaysianEVs.js',   tests: 'car-art.tests.js' },
  saved:    { src: 'src/core/utils/savedPlaces.ts',       out: 'savedPlaces.js',    tests: 'saved-places.tests.js' },
  evstats:  { src: 'src/core/utils/evStats.ts',           out: 'evStats.js',        tests: 'ev-stats.tests.js' },
};

function findFile(dir, name) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { const r = findFile(p, name); if (r) return r; }
    else if (e.name === name) return p;
  }
  return null;
}

const wanted = process.argv.slice(2);
const names = wanted.length ? wanted : Object.keys(SUITES);
let failed = false;
for (const name of names) {
  const suite = SUITES[name];
  if (!suite) { console.error(`Unknown suite "${name}". Known: ${Object.keys(SUITES).join(', ')}`); process.exit(2); }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), `plugout-${name}-`));
  try {
    console.log(`\n== ${name} ==`);
    execFileSync('npx', ['tsc', suite.src, '--outDir', out, '--target', 'es2020', '--module', 'commonjs',
      '--skipLibCheck', '--strict', '--lib', 'es2020,dom'], { cwd: root, stdio: 'inherit' });
    const compiled = findFile(out, suite.out);
    const r = spawnSync(process.execPath, [path.join(__dirname, suite.tests), compiled], { stdio: 'inherit' });
    if (r.status !== 0) failed = true;
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
}
process.exitCode = failed ? 1 : 0;
