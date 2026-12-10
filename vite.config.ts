import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync('./package.json', 'utf8')) as { version: string };

/** Stands for the API origin in public/_headers; the build and `vite preview` swap in the real one. */
const ORIGIN_PLACEHOLDER = '__SUPABASE_ORIGIN__';

/** The origin the app's API calls go to: `VITE_SUPABASE_URL`'s, or the local stack's. */
function supabaseOrigin(env: Record<string, string>, production: boolean): string {
  if (!env.VITE_SUPABASE_URL && production) {
    throw new Error(
      'VITE_SUPABASE_URL is not set: a production build needs it for the CSP and the API',
    );
  }
  return new URL(env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321').origin;
}

/**
 * `vite preview` applies the same headers Cloudflare serves from public/_headers (the `/*`
 * block), with the API origin swapped for the one this build talks to, so e2e and
 * Lighthouse run under the real CSP.
 */
function previewHeaders(origin: string): Record<string, string> {
  const block = readFileSync('./public/_headers', 'utf8').split(/\n\s*\n/)[0] ?? '';
  const headers: Record<string, string> = {};
  for (const line of block.split('\n').slice(1)) {
    const at = line.indexOf(':');
    if (at > 0) headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  for (const [name, value] of Object.entries(headers)) {
    headers[name] = value.replaceAll(ORIGIN_PLACEHOLDER, origin);
  }
  return headers;
}

/** Writes `dist/_headers` with the API origin in the CSP. */
function headersFile(origin: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'grithouse-headers',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const file = resolve(outDir, '_headers');
      if (!existsSync(file)) return;
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll(ORIGIN_PLACEHOLDER, origin));
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env } as Record<
    string,
    string
  >;
  const origin = supabaseOrigin(env, command === 'build' && mode === 'production');
  return {
    preview: { headers: previewHeaders(origin) },
    plugins: [
      svelte(),
      headersFile(origin),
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
      'import.meta.env.VITE_VAPID_PUBLIC_KEY': JSON.stringify(env.VITE_VAPID_PUBLIC_KEY ?? ''),
      __APP_VERSION__: JSON.stringify(pkg.version),
      // Changes with every build: sync retries set-aside changes once per build.
      __BUILD_ID__: JSON.stringify(process.env.GITHUB_SHA ?? String(Date.now())),
    },
    build: { target: 'es2022', sourcemap: false },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
    },
  };
});
