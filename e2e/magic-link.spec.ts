import { createClient } from '@supabase/supabase-js';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';
const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

/** Sign-ups are off, so the test account is made with the admin API, already confirmed. */
async function createUser(request: APIRequestContext, email: string) {
  const res = await request.post(`${SUPABASE_URL}/auth/v1/admin/users`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    data: { email, email_confirm: true },
  });
  expect(res.ok()).toBe(true);
}

interface Mail {
  Subject: string;
  HTML: string;
  Text: string;
}

/** The newest mail to `email`, as Mailpit reports it. */
async function mailTo(request: APIRequestContext, email: string): Promise<Mail> {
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

const linkIn = (mail: Mail) =>
  /href="([^"]+\/auth\/v1\/verify[^"]+)"/.exec(mail.HTML)?.[1]?.replaceAll('&amp;', '&') ?? '';
const codeIn = (mail: Mail) => /\b(\d{6})\b/.exec(mail.Subject)?.[1] ?? '';

async function askForLink(page: Page, email: string) {
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
}

// Needs the local Supabase stack (`supabase start`); CI starts it. Skipped otherwise.
test.skip(!process.env.E2E_AUTH, 'set E2E_AUTH=1 with the local Supabase stack running');

test('typing the code from the email signs in, and the session survives a reload', async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for the real mail flow');
  const email = `e2e-${Date.now()}@example.test`;
  await createUser(request, email);
  await askForLink(page, email);
  const mail = await mailTo(request, email);
  expect(mail.Subject).toMatch(/^GritHouse sign-in code: \d{6}$/);
  expect(mail.HTML).toContain('Or type this code');

  await page.getByLabel('6-digit code').fill('000000');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('That code doesn’t match.')).toBeVisible();

  await page.getByLabel('6-digit code').fill(codeIn(mail).replace(/^(\d{3})(\d{3})$/, '$1 $2'));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).filter({ visible: true }).click();
  await expect(page.getByText(email)).toBeVisible();
});

test('tapping the link in the browser that asked signs in', async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for the real mail flow');
  const email = `link-${Date.now()}@example.test`;
  await createUser(request, email);
  await askForLink(page, email);
  const link = linkIn(await mailTo(request, email));
  expect(link).not.toBe('');
  await page.goto(link);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('the link in another browser lands on Sign in and uses the code up', async ({
  page,
  browser,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for the real mail flow');
  const email = `other-${Date.now()}@example.test`;
  await createUser(request, email);
  await askForLink(page, email);
  const mail = await mailTo(request, email);

  const other = await browser.newContext();
  const stranger = await other.newPage();
  await stranger.goto(linkIn(mail));
  await expect(stranger.getByRole('alert')).toHaveText(
    /This link only works where you asked for it/,
  );
  await expect(
    stranger.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
  ).toBeVisible();
  await other.close();
  // Tapping the link used the email up, so its code no longer works; GoTrue reports it as wrong.
  await page.getByLabel('6-digit code').fill(codeIn(mail));
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByText('That code doesn’t match.')).toBeVisible();
});

test('the sign-in email carries both the link and a 6-digit code that signs in on any device', async ({
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough');
  const email = `code-${Date.now()}@example.test`;
  await createUser(request, email);
  // A client with its own storage stands in for a second device that never asked for the link.
  const device = createClient(SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY ?? '', {
    auth: { flowType: 'pkce', persistSession: false, autoRefreshToken: false },
  });
  const sent = await device.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  expect(sent.error).toBeNull();
  const mail = await mailTo(request, email);
  expect(linkIn(mail)).not.toBe('');
  expect(mail.Text).toContain(codeIn(mail));

  const wrong = await device.auth.verifyOtp({ email, token: '000000', type: 'email' });
  expect(wrong.error).not.toBeNull();
  const ok = await device.auth.verifyOtp({ email, token: codeIn(mail), type: 'email' });
  expect(ok.error).toBeNull();
  expect(ok.data.session?.user.email).toBe(email);
});

test('an address with no account looks the same as one with an account', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough');
  await page.goto('/');
  await page.getByLabel('Email').fill(`nobody-${Date.now()}@example.test`);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('the server refuses to create accounts', async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough');
  const res = await request.post(`${SUPABASE_URL}/auth/v1/signup`, {
    headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY ?? '' },
    data: { email: `signup-${Date.now()}@example.test`, password: 'correct horse battery 1' },
  });
  expect(res.ok()).toBe(false);
});
