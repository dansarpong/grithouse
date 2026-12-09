// Measures what a cold first visit transfers: loads the page in a fresh Chromium profile through
// the Chrome DevTools Protocol, waits for the service worker to finish precaching, and prints one
// row per request (the page's own and the service worker's) with its transferred bytes and cache source.
// Usage: node scripts/measure-first-load.mjs [url]   (needs `pnpm build && pnpm preview`)
import { chromium } from '@playwright/test';
import { createServer, request } from 'node:http';

const target = process.argv[2] ?? 'http://localhost:4173';
const { hostname, port } = new URL(target);
const hits = [];

// A pass-through proxy in front of the preview server: every request that reaches it was not
// answered from the browser's HTTP cache or a service worker, and the bytes it relays are the
// compressed bodies on the wire.
const proxy = createServer((req, res) => {
  const up = request(
    { hostname, port, path: req.url, method: req.method, headers: req.headers },
    (r) => {
      const hit = {
        path: req.url,
        status: r.statusCode,
        encoding: r.headers['content-encoding'] ?? 'identity',
        cacheControl: r.headers['cache-control'] ?? '',
        requestCache: req.headers['cache-control'] ?? req.headers.pragma ?? '',
        bytes: 0,
      };
      hits.push(hit);
      r.on('data', (c) => (hit.bytes += c.length));
      res.writeHead(r.statusCode, r.headers);
      r.pipe(res);
    },
  );
  req.pipe(up);
});
await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${proxy.address().port}/`;

const browser = await chromium.launch({ channel: process.env.CI ? 'chrome' : undefined });
const context = await browser.newContext({ serviceWorkers: 'allow' });
const page = await context.newPage();
await page.goto(url, { waitUntil: 'networkidle' });
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForTimeout(4000);
await browser.close();
proxy.close();

let total = 0;
const seen = new Map();
for (const h of hits) {
  total += h.bytes;
  seen.set(h.path, (seen.get(h.path) ?? 0) + 1);
  console.log(
    `${String(h.bytes).padStart(8)}  ${h.status} ${h.encoding.padEnd(8)} req-cache=${(h.requestCache || '-').padEnd(10)} ${h.path}`,
  );
}
const twice = [...seen].filter(([, n]) => n > 1).length;
console.log(
  `\nTransferred: ${(total / 1024).toFixed(1)} KB (bodies) over ${hits.length} requests; ${twice} paths fetched more than once`,
);
