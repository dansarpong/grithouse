import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };

/**
 * The Worker's VAPID public key, which the browser needs to subscribe to push. It is public and
 * lives in wrangler.jsonc (`VAPID_PUBLIC_KEY`), so the build reads it from there; the
 * `VITE_VAPID_PUBLIC_KEY` environment variable overrides it.
 */
function vapidPublicKey(): string {
  if (process.env.VITE_VAPID_PUBLIC_KEY) return process.env.VITE_VAPID_PUBLIC_KEY;
  const m = /"VAPID_PUBLIC_KEY"\s*:\s*"([^"]+)"/.exec(readFileSync('./wrangler.jsonc', 'utf8'));
  return m?.[1] ?? '';
}

/**
 * `vite preview` applies the same headers Cloudflare serves from public/_headers (the `/*`
 * block), with the API origin swapped for the one this build talks to, so e2e and
 * Lighthouse run under the real CSP.
 */
function previewHeaders(): Record<string, string> {
  const block = readFileSync('./public/_headers', 'utf8').split(/\n\s*\n/)[0] ?? '';
  const headers: Record<string, string> = {};
  for (const line of block.split('\n').slice(1)) {
    const at = line.indexOf(':');
    if (at > 0) headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  const api = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  if (api && headers['Content-Security-Policy']) {
    headers['Content-Security-Policy'] = headers['Content-Security-Policy'].replace(
      'https://izzddsfkwdqyapqlmvgl.supabase.co',
      new URL(api).origin,
    );
  }
  return headers;
}

export default defineConfig({
  preview: { headers: previewHeaders() },
  plugins: [
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: {
        name: 'GritHouse',
        short_name: 'GritHouse',
        description: 'Habits that move your goals.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#F4F2EE',
        theme_color: '#F4F2EE',
        icons: [
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: 'icon-maskable.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        importScripts: ['push-sw.js'],
        skipWaiting: true,
        clientsClaim: true,
      },
    }),
  ],
  define: {
    'import.meta.env.VITE_VAPID_PUBLIC_KEY': JSON.stringify(vapidPublicKey()),
    __APP_VERSION__: JSON.stringify(pkg.version),
    // Changes with every build: sync retries set-aside changes once per build.
    __BUILD_ID__: JSON.stringify(process.env.GITHUB_SHA ?? String(Date.now())),
  },
  build: { target: 'es2022', sourcemap: false },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
