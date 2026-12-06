import { expect, test } from '@playwright/test';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

// Needs the local Supabase stack (`supabase start`); CI starts it. Skipped otherwise.
test.skip(!process.env.E2E_AUTH, 'set E2E_AUTH=1 with the local Supabase stack running');

test('email magic link signs in, and the session survives a reload', async ({
  page,
  request,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for the real mail flow');
  const email = `e2e-${Date.now()}@example.test`;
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
