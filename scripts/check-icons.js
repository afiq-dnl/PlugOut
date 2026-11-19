#!/usr/bin/env node
/**
 * Icon-name check for @expo/vector-icons' MaterialCommunityIcons.
 *
 * Why: a wrong icon name does not crash, it silently renders a "?" box. TypeScript only
 * catches it when the prop is typed; names passed as `string` or `as any` slip through
 * (that is how invalid Feather-style names reached the Analytics screen).
 *
 * What it checks: in every file under src/ that imports MaterialCommunityIcons, the string
 * literals assigned to a JSX `name=` prop and to `icon`, `iconName`, `leftIcon`, `rightIcon`,
 * `activeIcon`, `inactiveIcon` (including the branches of a ternary) must exist in the
 * library's real glyph map. Icons returned from a function typed `MCIName` are already
 * covered by `tsc`.
 *
 * Usage:  npm run check:icons        (exits 1 and lists file:line + suggestions on failure)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const GLYPHS_PATH = path.join(
  ROOT,
  'node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json',
);

if (!fs.existsSync(GLYPHS_PATH)) {
  console.error('check-icons: glyph map not found. Run `npm install` first.\n  expected: ' + GLYPHS_PATH);
  process.exit(2);
}
const GLYPHS = new Set(Object.keys(JSON.parse(fs.readFileSync(GLYPHS_PATH, 'utf8'))));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) out.push(p);
  }
  return out;
}

/** Blank out comments but keep every character position, so line numbers stay correct. */
function blankComments(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, (m, pre) => pre + ' '.repeat(m.length - pre.length));
}

/** Collect the icon-name string literals from the value expression that starts at `start`. */
function readValueStrings(text, start) {
  const found = [];
  let i = start;
  while (i < text.length && /\s/.test(text[i])) i++;

  // `icon="x"` / `icon: 'x'`: a single literal, nothing else belongs to this value.
  if (text[i] === "'" || text[i] === '"') {
    const q = text[i];
    let j = i + 1;
    while (j < text.length && text[j] !== q) { if (text[j] === '\\') j++; j++; }
    return [{ value: text.slice(i + 1, j), index: i }];
  }

  let depth = 0;
  const jsxBrace = text[i] === '{';
  if (jsxBrace) { depth = 1; i++; }
  for (const begin = i; i < text.length && i - begin < 400; i++) {
    const ch = text[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1;
      while (j < text.length && text[j] !== ch) { if (text[j] === '\\') j++; j++; }
      const value = text.slice(i + 1, j);
      const before = text.slice(Math.max(0, i - 12), i);
      const isComparison = /(?:===|!==|==|!=)\s*$/.test(before) || /\bcase\s*$/.test(before); // `x === 'DCFast'`
      const isIndexedType = /\[\s*$/.test(before);                                           // `Props['name']`
      if (!isComparison && !isIndexedType && !value.startsWith('#') && !(ch === '`' && value.includes('${'))) {
        found.push({ value, index: i });
      }
      i = j;
      continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']') { if (depth === 0) break; depth--; }
    else if (ch === '}') { if (depth === 0) break; depth--; if (jsxBrace && depth === 0) break; }
    else if ((ch === ',' || ch === ';') && depth === 0) break;
    else if (ch === '\n' && depth === 0 && !jsxBrace && found.length > 0) break;
  }
  return found;
}

function levenshtein(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

// Feather / Lucide / Ionicons names that agents (and people) reach for by habit -> the MDI name.
const FAMILIAR = {
  zap: 'lightning-bolt', activity: 'pulse', 'refresh-cw': 'refresh', 'dollar-sign': 'cash', wind: 'weather-windy',
  sun: 'white-balance-sunny', moon: 'weather-night', 'bar-chart': 'chart-bar', 'bar-chart-2': 'chart-bar',
  'alert-triangle': 'alert', settings: 'cog', user: 'account', users: 'account-group', 'map-pin': 'map-marker',
  search: 'magnify', trash: 'delete', 'trash-2': 'delete', edit: 'pencil', 'edit-2': 'pencil', x: 'close',
  'x-circle': 'close-circle', 'log-out': 'logout', 'log-in': 'login', 'navigation-2': 'navigation-variant',
  'message-circle': 'message', info: 'information', 'external-link': 'open-in-new', 'more-horizontal': 'dots-horizontal',
  'more-vertical': 'dots-vertical', sliders: 'tune', 'share-2': 'share-variant', 'thumbs-up': 'thumb-up',
  tool: 'wrench', cpu: 'chip', crosshair: 'crosshairs-gps', 'battery-full': 'battery', 'plug-zap': 'ev-plug-type2',
};

function suggest(name) {
  const parts = name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const scored = [];
  for (const g of GLYPHS) {
    let score = levenshtein(name.toLowerCase(), g);
    if (parts.length && parts.every((p) => g.includes(p))) score -= 3;
    scored.push([score, g]);
  }
  const ranked = scored.sort((x, y) => x[0] - y[0] || x[1].length - y[1].length).slice(0, 3).map((s) => s[1]);
  const familiar = FAMILIAR[name] && GLYPHS.has(FAMILIAR[name]) ? [FAMILIAR[name]] : [];
  return [...new Set([...familiar, ...ranked])].slice(0, 3);
}

// JSX `name=` prop, and the icon-ish property/variable names (`icon: ...`, `iconName = ...`).
const CONTEXT = /(?:\bname\s*=(?!=)|\b(?:icon|iconName|leftIcon|rightIcon|activeIcon|inactiveIcon)\s*(?::|=(?!=))(?=\s*[^\s=]))/g;

const problems = [];
let filesChecked = 0;
let namesChecked = 0;

for (const file of walk(SRC)) {
  const raw = fs.readFileSync(file, 'utf8');
  if (!/MaterialCommunityIcons/.test(raw)) continue;
  filesChecked++;
  const text = blankComments(raw);
  let m;
  CONTEXT.lastIndex = 0;
  while ((m = CONTEXT.exec(text))) {
    for (const { value, index } of readValueStrings(text, m.index + m[0].length)) {
      namesChecked++;
      if (GLYPHS.has(value)) continue;
      const line = text.slice(0, index).split('\n').length;
      problems.push({ file: path.relative(ROOT, file), line, value });
    }
  }
}

if (problems.length === 0) {
  console.log(`check-icons: OK. ${namesChecked} icon names in ${filesChecked} files all exist in MaterialCommunityIcons.`);
  process.exit(0);
}

console.error(`check-icons: ${problems.length} unknown icon name${problems.length === 1 ? '' : 's'} (these render as "?"):\n`);
for (const p of problems) {
  console.error(`  ${p.file}:${p.line}  "${p.value}"   did you mean: ${suggest(p.value).join(', ')}`);
}
console.error('\nBrowse valid names: https://pictogrammers.com/library/mdi/');
process.exit(1);
