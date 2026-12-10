import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { requireAuth } from './mail-helpers';
import { createAccount, seedAccount } from './sync-helpers';

// Two devices of one account against the local Supabase stack: a rename made on one reaches the other.
requireAuth();

const PASS = 'rain on the tin roof';
const pill = (page: Page) => page.getByTestId('sync-pill').filter({ visible: true });

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for two-device sync');
});

async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('a rename made on one device shows on the other after it unlocks', async ({
  browser,
  request,
}) => {
  const account = await createAccount(request, 'jt1');
  const open = async (): Promise<[BrowserContext, Page]> => {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
    await seedAccount(context, request, account);
    const page = await context.newPage();
    await page.goto('/journal');
    return [context, page];
  };
  const [ctxA, a] = await open();
  const [ctxB, b] = await open();

  await a.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await a.getByLabel('Type it again').fill(PASS);
  await a.getByLabel('I understand a lost passphrase means a lost journal').check();
  await a.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(a.getByText('Nothing written yet.')).toBeVisible({ timeout: 20_000 });
  await a.getByRole('link', { name: 'Write the first entry' }).click();
  await a.getByLabel('Title').fill('Sunday notes');
  await a.getByLabel('Body').fill('Good week.');
  await expect(a.getByText('Saved, encrypted')).toBeVisible();
  await a.getByRole('button', { name: '+ Tag' }).click();
  const field = a.getByLabel('Tag', { exact: true });
  await field.fill('work');
  await field.press('Enter');
  await field.press('Escape');
  await expect(a.getByText('Saved, encrypted')).toBeVisible();

  await go(a, '/appearance/journal-tags');
  await expect(a.locator('.tag-name')).toHaveText(['work']);
  await a.getByRole('button', { name: 'Rename work' }).click();
  const sheet = a.getByRole('dialog', { name: 'Rename “work”' });
  await sheet.getByLabel('Rename “work”').fill('job');
  await sheet.getByRole('button', { name: 'Rename' }).click();
  await expect(a.locator('.tag-name')).toHaveText(['job']);
  await go(a, '/journal');
  await expect(pill(a)).toHaveText('Synced', { timeout: 20_000 });

  await b.reload();
  await b.getByRole('button', { name: 'Unlock' }).waitFor({ timeout: 20_000 });
  await b.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await b.getByRole('button', { name: 'Unlock' }).click();
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible({ timeout: 20_000 });
  await go(b, '/appearance/journal-tags');
  await expect(b.locator('.tag-name')).toHaveText(['job']);
  await Promise.all([ctxA.close(), ctxB.close()]);
});
