import { expect, test } from '@playwright/test';
import { askForLink, codeIn, createUser, linkIn, mailTo, requireAuth } from './mail-helpers';

// Real mail with the code UI on (`phone-code` project, VITE_EMAIL_CODE=1). Needs the local Supabase stack.
requireAuth();

test('typing the code from the email signs in, and the session survives a reload', async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-code', 'one project is enough for the real mail flow');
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

test('the link in another browser lands on Sign in and uses the code up', async ({
  page,
  browser,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone-code', 'one project is enough for the real mail flow');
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
