import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';
export const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(SUPABASE_URL).hostname)) {
  throw new Error('The e2e admin helpers only talk to a local Supabase (127.0.0.1 or localhost)');
}
export const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

/** Sign-ups are off, so the test account is made with the admin API, already confirmed. */
export async function createUser(request: APIRequestContext, email: string) {
  const res = await request.post(`${SUPABASE_URL}/auth/v1/admin/users`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    data: { email, email_confirm: true },
  });
  expect(res.ok()).toBe(true);
}

export interface Mail {
  Subject: string;
  HTML: string;
  Text: string;
}

/** The newest mail to `email`, as Mailpit reports it. */
export async function mailTo(request: APIRequestContext, email: string): Promise<Mail> {
  let full: (Mail & { Subject?: string }) | undefined;
  await expect
    .poll(
      async () => {
        const list = await (await request.get(`${MAILPIT}/api/v1/messages`)).json();
        const msg = list.messages?.find((m: { To: { Address: string }[] }) =>
          m.To.some((t) => t.Address === email),
        );
        if (!msg) return false;
        full = await (await request.get(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
        return true;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  return full!;
}

export const linkIn = (mail: Mail) =>
  /href="([^"]+\/auth\/v1\/verify[^"]+)"/.exec(mail.HTML)?.[1]?.replaceAll('&amp;', '&') ?? '';
export const codeIn = (mail: Mail) => /\b(\d{6})\b/.exec(mail.Subject)?.[1] ?? '';

export async function askForLink(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
}

/** Real-mail tests need the local Supabase stack (`supabase start`); CI starts it. Skipped otherwise. */
export function requireAuth() {
  test.skip(!process.env.E2E_AUTH, 'set E2E_AUTH=1 with the local Supabase stack running');
}
