// Fails when the built app goes over the plan's budgets (compressed sizes):
// JavaScript for Today <= 150 KB, whole first load <= 350 KB.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const JS_LIMIT = 150 * 1024;
const TOTAL_LIMIT = 350 * 1024;

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const refs = new Set(
  [...html.matchAll(/(?:src|href)="\/([^"]+\.(?:js|css|svg|webmanifest|png|woff2?))"/g)].map(
    (m) => m[1],
  ),
);

// Lazy chunks aren't in index.html; the entry's static imports are covered by modulepreload tags.
const gz = (file) => gzipSync(readFileSync(join(DIST, file)), { level: 9 }).length;

let js = 0;
let total = gz('index.html');
const rows = [['index.html', total]];
for (const file of refs) {
  if (!existsSync(join(DIST, file))) continue;
  const size = gz(file);
  rows.push([file, size]);
  total += size;
  if (file.endsWith('.js')) js += size;
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
for (const [file, size] of rows) console.log(`${kb(size).padStart(10)}  ${file}`);
console.log(`\nJS for Today: ${kb(js)} (limit ${kb(JS_LIMIT)})`);
console.log(`First load:   ${kb(total)} (limit ${kb(TOTAL_LIMIT)})`);

let failed = false;
if (js > JS_LIMIT) {
  console.error('FAIL: JavaScript for Today is over budget');
  failed = true;
}
if (total > TOTAL_LIMIT) {
  console.error('FAIL: first load is over budget');
  failed = true;
}
process.exit(failed ? 1 : 0);
