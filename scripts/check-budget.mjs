// Fails when the built app goes over the plan's budgets (compressed sizes):
// JavaScript <= 150 KB, whole first load <= 350 KB.
// Counted conservatively: every JS and CSS file in dist, lazy chunks included (so a route
// split out later can't hide its weight), plus the service worker and its runtime.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const JS_LIMIT = 150 * 1024;
const TOTAL_LIMIT = 350 * 1024;

const gz = (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [relative(DIST, path)];
  });
}

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const referenced = new Set(
  [...html.matchAll(/(?:src|href)="\/([^"]+\.(?:js|css|svg|webmanifest|png|woff2?))"/g)].map(
    (m) => m[1],
  ),
);
const all = walk(DIST);
const code = all.filter((f) => /\.(?:js|css)$/.test(f));
const files = new Set([...referenced, ...code]);

let js = 0;
let total = gz('index.html');
const rows = [['index.html', total, 'page']];
for (const file of [...files].sort()) {
  if (!existsSync(join(DIST, file))) continue;
  const size = gz(file);
  const isWorker = file === 'sw.js' || /^workbox-.*\.js$/.test(file);
  rows.push([file, size, isWorker ? 'worker' : referenced.has(file) ? 'entry' : 'lazy']);
  total += size;
  if (file.endsWith('.js')) js += size;
}
if (!all.includes('sw.js')) {
  console.error('FAIL: dist/sw.js is missing, so the service worker is not counted');
  process.exit(1);
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
for (const [file, size, kind] of rows)
  console.log(`${kb(size).padStart(10)}  ${kind.padEnd(6)}  ${file}`);
console.log(`\nJavaScript:  ${kb(js)} (limit ${kb(JS_LIMIT)})`);
console.log(`First load:  ${kb(total)} (limit ${kb(TOTAL_LIMIT)})`);

let failed = false;
if (js > JS_LIMIT) {
  console.error('FAIL: JavaScript is over budget');
  failed = true;
}
if (total > TOTAL_LIMIT) {
  console.error('FAIL: first load is over budget');
  failed = true;
}
process.exit(failed ? 1 : 0);
