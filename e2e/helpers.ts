import type { Page } from '@playwright/test';

export const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
export const USER = { id: '0190aaaa-0000-7000-8000-0000000000aa', email: 'me@example.test' };

/** Puts a not-yet-expired session in storage so the app opens signed in without a server. */
export async function seedSession(page: Page, { withSession = true } = {}) {
  const key = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  await page.addInitScript(
    ({ key, user, withSession }) => {
      localStorage.setItem('gh.identity', JSON.stringify(user));
      if (!withSession) return;
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'e2e.access.token',
          refresh_token: 'e2e-refresh',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: {
            id: user.id,
            email: user.email,
            aud: 'authenticated',
            role: 'authenticated',
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        }),
      );
    },
    { key, user: USER, withSession },
  );
}
