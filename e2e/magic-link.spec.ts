import { expect, test, type APIRequestContext } from '@playwright/test';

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

// Needs the local Supabase stack (`supabase start`); CI starts it. Skipped otherwise.
test.skip(!process.env.E2E_AUTH, 'set E2E_AUTH=1 with the local Supabase stack running');

test('email magic link signs in, and the session survives a reload', async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for the real mail flow');
  const email = `e2e-${Date.now()}@example.test`;
  await createUser(request, email);
  await page.goto('/');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();

  let link = '';
  await expect
    .poll(
      async () => {
        const list = await (await request.get(`${MAILPIT}/api/v1/messages`)).json();
        const msg = list.messages?.find((m: { To: { Address: string }[] }) =>
          m.To.some((t) => t.Address === email),
        );
        if (!msg) return '';
        const full = await (await request.get(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
        link =
          /href="([^"]+\/auth\/v1\/verify[^"]+)"/.exec(full.HTML)?.[1]?.replaceAll('&amp;', '&') ??
          '';
        return link;
      },
      { timeout: 20_000 },
    )
    .not.toBe('');

  await page.getByLabel('Or paste the link here').fill(link);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();

  await page.reload();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  await page.getByRole('link', { name: 'Settings' }).filter({ visible: true }).click();
  await expect(page.getByText(email)).toBeVisible();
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
