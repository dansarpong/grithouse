// Fails when the built app goes over the plan's budgets (compressed sizes):
// - JavaScript <= 150 KB: what Today needs to render (the entry chunk and its static imports, the
//   service worker and its runtime). Route chunks loaded on demand are not in it.
// - Each lazy chunk <= 16 KB and all JavaScript <= 200 KB, so nothing can hide in a lazy chunk.
// - First load <= 350 KB: what a cold first visit puts on the wire. Today's files plus the service
//   worker's precache, which fetches every precached file again once it installs.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const JS_LIMIT = 150 * 1024;
const TOTAL_LIMIT = 350 * 1024;
const LAZY_LIMIT = 16 * 1024;
const ALL_JS_LIMIT = 200 * 1024;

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
let lazyJs = 0;
let biggest = ['', 0];
let today = gz('index.html');
const rows = [['index.html', today, 'page']];
for (const file of [...files].sort()) {
  if (!existsSync(join(DIST, file))) continue;
  const size = gz(file);
  const isWorker = file === 'sw.js' || /^workbox-.*\.js$/.test(file);
  const kind = isWorker ? 'worker' : referenced.has(file) ? 'entry' : 'lazy';
  rows.push([file, size, kind]);
  if (kind !== 'lazy' || /workbox-window/.test(file)) today += size;
  if (file.endsWith('.js')) {
    // The service worker's registration helper loads at startup, so it counts as Today's.
    if (referenced.has(file) || isWorker || /workbox-window/.test(file)) js += size;
    else {
      lazyJs += size;
      if (size > biggest[1]) biggest = [file, size];
    }
  }
}
if (!all.includes('sw.js')) {
  console.error('FAIL: dist/sw.js is missing, so the service worker is not counted');
  process.exit(1);
}

// The service worker fetches every file in its precache manifest on install, after Today's own.
const manifest = readFileSync(join(DIST, 'sw.js'), 'utf8');
const precached = new Set(
  [...manifest.matchAll(/url:"([^"]+)"/g)]
    .map((m) => m[1])
    .filter((f) => existsSync(join(DIST, f))),
);
const precache = [...precached].reduce((sum, f) => sum + gz(f), 0);
const total = today + precache;

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
for (const [file, size, kind] of rows)
  console.log(`${kb(size).padStart(10)}  ${kind.padEnd(6)}  ${file}`);
console.log(`\nJavaScript:  ${kb(js)} (limit ${kb(JS_LIMIT)})`);
console.log(
  `Lazy chunks: ${kb(lazyJs)} in total, largest ${biggest[0]} ${kb(biggest[1])} (limit ${kb(LAZY_LIMIT)} each); all JavaScript ${kb(js + lazyJs)} (limit ${kb(ALL_JS_LIMIT)})`,
);
console.log(
  `First load:  ${kb(total)} (limit ${kb(TOTAL_LIMIT)}): Today ${kb(today)} + service-worker precache ${kb(precache)}`,
);

let failed = false;
if (js > JS_LIMIT) {
  console.error('FAIL: JavaScript is over budget');
  failed = true;
}
if (biggest[1] > LAZY_LIMIT) {
  console.error(`FAIL: lazy chunk ${biggest[0]} is over budget`);
  failed = true;
}
if (js + lazyJs > ALL_JS_LIMIT) {
  console.error('FAIL: all JavaScript is over budget');
  failed = true;
}
if (total > TOTAL_LIMIT) {
  console.error('FAIL: first load is over budget');
  failed = true;
}
process.exit(failed ? 1 : 0);
