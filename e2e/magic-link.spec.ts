import { createClient } from '@supabase/supabase-js';
import { expect, test } from '@playwright/test';
import {
  askForLink,
  codeIn,
  createUser,
  linkIn,
  mailTo,
  requireAuth,
  SUPABASE_URL,
} from './mail-helpers';

// Needs the local Supabase stack (`supabase start`); CI starts it. Skipped otherwise.
requireAuth();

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

test('the link in another browser lands on Sign in and uses the email up', async ({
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
  await expect(
    stranger.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
  ).toBeVisible();
  await expect(stranger.getByRole('alert')).toHaveText(
    /That link only works in the browser where you asked for it/,
  );
  await other.close();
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

test('an address with no account looks the same as one with an account, in this UI only', async ({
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
