#!/usr/bin/env node
// Runner: compile the client to a temp dir, then run the tests against it.
const { execFileSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'overpass-client-'));
try {
  execFileSync('npx', ['tsc', 'src/core/services/overpassClient.ts', '--outDir', out,
    '--target', 'es2020', '--module', 'commonjs', '--skipLibCheck', '--strict', '--lib', 'es2020,dom'],
    { cwd: root, stdio: 'inherit' });
  const r = spawnSync(process.execPath, [path.join(__dirname, 'overpass-client.tests.js'), out], { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
} finally {
  fs.rmSync(out, { recursive: true, force: true });
}
