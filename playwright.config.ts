import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4173);
// A second build with the code sign-in UI on, for e2e/email-code.spec.ts.
const codePort = port + 1;

const env = {
  VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  VITE_SUPABASE_ANON_KEY: process.env.VITE_SUPABASE_ANON_KEY ?? 'e2e-placeholder-key',
  VITE_VAPID_PUBLIC_KEY:
    process.env.VITE_VAPID_PUBLIC_KEY ??
    'BCZpXu_h5TjvwpheWQG1MQy6fxeUF4WNMG_TVxp7oFA-1YBloghvwXzfNHaUEUPMb5FNFTrW2HJeMssYmyDhDiI',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    // CI uses the runner's Chrome instead of downloading a browser.
    channel: process.env.CI ? 'chrome' : undefined,
  },
  projects: [
    { name: 'phone', testIgnore: /email-code/, use: { ...devices['Pixel 7'] } },
    {
      name: 'laptop',
      testIgnore: /email-code/,
      // Layout, nav and axe per screen only: the laptop run is tagged, the phone run covers the rest.
      grep: /@laptop/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'phone-code',
      testMatch: /email-code/,
      use: { ...devices['Pixel 7'], baseURL: `http://localhost:${codePort}` },
    },
  ],
  webServer: [
    {
      command: `pnpm build && pnpm exec vite preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env,
    },
    {
      command: `pnpm exec vite build --outDir dist-code && pnpm exec vite preview --outDir dist-code --port ${codePort} --strictPort --bypass-lock`,
      url: `http://localhost:${codePort}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { ...env, VITE_EMAIL_CODE: '1' },
    },
  ],
});
