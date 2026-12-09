import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { requireAuth } from './mail-helpers';
import { createAccount, localRows, seedAccount, serverRows, type Account } from './sync-helpers';

// Two devices of one account against the local Supabase stack: the server only ever holds ciphertext.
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

/** The sync pill is in the top bar of the list, not of an entry. */
async function synced(page: Page) {
  await go(page, '/journal');
  await expect(pill(page)).toHaveText('Synced', { timeout: 20_000 });
}

/** A device pulls when it comes online or is shown: the nudge a test sends instead of waiting for the poll. */
const nudge = (page: Page) => page.evaluate(() => dispatchEvent(new Event('online')));

async function devices(
  browser: import('@playwright/test').Browser,
  request: import('@playwright/test').APIRequestContext,
  label: string,
) {
  const account = await createAccount(request, label);
  const open = async (): Promise<[BrowserContext, Page]> => {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
    await seedAccount(context, request, account);
    const page = await context.newPage();
    await page.goto('/journal');
    return [context, page];
  };
  const [ctxA, a] = await open();
  const [ctxB, b] = await open();
  return { account, ctxA, a, ctxB, b };
}

async function turnOn(page: Page) {
  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByLabel('Type it again').fill(PASS);
  await page.getByLabel('I understand a lost passphrase means a lost journal').check();
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible({ timeout: 20_000 });
}

async function unlock(page: Page, pass = PASS) {
  // The key check arrives with the first pull: until then there is nothing to unlock.
  await page.getByRole('button', { name: 'Unlock' }).waitFor({ timeout: 20_000 });
  await page.getByLabel('Passphrase', { exact: true }).fill(pass);
  await page.getByRole('button', { name: 'Unlock' }).click();
}

/**
 * Fills the entry and waits for the save. With `account`, it waits for the stored text's stamp to change:
 * "Saved, encrypted" can still be the label of an earlier save while the 1 s save pause is running, and a
 * save that lands after the device is back online is a second edit over whatever it pulled. An unchanged
 * title is not filled again: under load its input and the body's fall in two saves a pause apart, and
 * each is an edit that can be kept as its own version.
 */
async function write(page: Page, title: string, body: string, account?: Account) {
  const stamp = async () =>
    account
      ? (
          await localRows<{ field_hlc: { body?: string }; conflict_of: string | null }>(
            page,
            account,
            'journal_entry',
          )
        )
          .filter((r) => !r.conflict_of)
          .map((r) => r.field_hlc.body)
          .join()
      : '';
  const before = await stamp();
  const field = page.getByLabel('Title');
  if ((await field.inputValue()) !== title) await field.fill(title);
  await page.getByLabel('Body').fill(body);
  await expect(page.getByText('Saved, encrypted')).toBeVisible();
  if (account) await expect.poll(stamp).not.toBe(before);
}

test('the server holds ciphertext; a new device unlocks it with the passphrase', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await devices(browser, request, 'jr1');
  await turnOn(a);
  await a.getByRole('link', { name: 'Write the first entry' }).click();
  await write(a, 'Sunday notes', 'Good week for code.');
  await synced(a);

  const rows = await serverRows<{ body: string; tags: string[]; deleted_at: string | null }>(
    request,
    account,
    'journal_entry',
  );
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows)).not.toContain('Sunday notes');
  expect(JSON.stringify(rows)).not.toContain('Good week');
  const settings = await serverRows<{ journal_key: { verifier: string } | null }>(
    request,
    account,
    'user_settings',
  );
  expect(JSON.stringify(settings)).not.toContain(PASS);

  // Device B has never unlocked it: it asks for the passphrase once, and a wrong one says so.
  await b.reload();
  await expect(b.getByText('Unlock your journal on this device')).toBeVisible({ timeout: 20_000 });
  await expect(b.getByText(/1 entry is here\./)).toBeVisible();
  await unlock(b, 'not the passphrase');
  await expect(b.getByText('That isn’t the passphrase. Check it and try again.')).toBeVisible();
  await unlock(b);
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible();
  await expect(b.getByText('Good week for code.')).toBeVisible();
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('two devices edit one entry offline: both versions are kept and can be reviewed', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await devices(browser, request, 'jr2');
  await turnOn(a);
  await a.getByRole('link', { name: 'Write the first entry' }).click();
  await write(a, 'Sunday notes', 'Start.');
  await synced(a);
  await b.reload();
  await unlock(b);
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible({ timeout: 20_000 });

  await ctxA.setOffline(true);
  await ctxB.setOffline(true);
  await go(a, '/journal');
  await a.getByRole('link', { name: /Sunday notes/ }).click();
  await write(a, 'Sunday notes', 'Edited on the first device.', account);
  await b.getByRole('link', { name: /Sunday notes/ }).click();
  await write(b, 'Sunday notes', 'Edited on the second device.', account);
  await ctxA.setOffline(false);
  await ctxB.setOffline(false);
  await synced(a);
  await synced(b);

  for (const page of [a, b]) {
    await go(page, '/journal');
    await expect(async () => {
      await nudge(page);
      await expect(page.getByText('Edited on two devices')).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 40_000 });
  }
  await go(b, '/journal');
  await b
    .getByRole('link', { name: /Sunday notes/ })
    .first()
    .click();
  await b.getByRole('button', { name: 'Review' }).click();
  await expect(b.getByText('Current · this device')).toBeVisible();
  await expect(b.getByText('Other version · another device')).toBeVisible();
  await b.getByRole('button', { name: 'Keep both as separate entries' }).click();
  await expect(b.locator('.toast-region')).toContainText('Kept both');
  await go(b, '/journal');
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toHaveCount(2);
  await expect(b.getByRole('link', { name: /\(other version\)/ })).toHaveCount(1);
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('a passphrase changed on one device locks the other until it has the new one', async ({
  browser,
  request,
}) => {
  const { ctxA, a, ctxB, b } = await devices(browser, request, 'jr3');
  await turnOn(a);
  await a.getByRole('link', { name: 'Write the first entry' }).click();
  await write(a, 'Sunday notes', 'Body.');
  await synced(a);
  await b.reload();
  await unlock(b);
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible({ timeout: 20_000 });

  await go(a, '/settings/journal/change');
  await a.getByLabel('Current passphrase').fill(PASS);
  await a.getByLabel('New passphrase').fill('a brand new passphrase');
  await a.getByLabel('Type it again').fill('a brand new passphrase');
  await a.getByRole('button', { name: 'Change passphrase' }).click();
  await expect(a.locator('.toast-region')).toContainText('Passphrase changed');
  await synced(a);

  await expect(async () => {
    await nudge(b);
    await expect(
      b.getByText('Your passphrase was changed on another device. Enter the new one.'),
    ).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 40_000 });
  await unlock(b, PASS);
  await expect(b.getByText('That isn’t the passphrase. Check it and try again.')).toBeVisible();
  await unlock(b, 'a brand new passphrase');
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible();
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('an edit pulled while the entry is open is kept when the open editor saves over it', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await devices(browser, request, 'jr4');
  await turnOn(a);
  await a.getByRole('link', { name: 'Write the first entry' }).click();
  await write(a, 'Sunday notes', 'Start.');
  await synced(a);
  await b.reload();
  await unlock(b);
  await expect(b.getByRole('link', { name: /Sunday notes/ })).toBeVisible({ timeout: 20_000 });

  // Device B saves its edit first; device A has the entry open and has not pulled it yet.
  await go(a, '/journal');
  await a.getByRole('link', { name: /Sunday notes/ }).click();
  await expect(a.getByLabel('Body')).toHaveValue('Start.');
  await b.getByRole('link', { name: /Sunday notes/ }).click();
  await write(b, 'Sunday notes', 'Written on the second device.');
  await synced(b);

  // A keeps typing with pauses under the app's 1 s save pause, so the entry stays unsaved while the
  // pull lands.
  const stamp = async () =>
    (await localRows<{ field_hlc: { body?: string } }>(a, account, 'journal_entry'))[0]?.field_hlc
      .body;
  const before = await stamp();
  let typed = false;
  const typing = a
    .getByLabel('Body')
    .pressSequentially(' Typed on the first device, slowly.', { delay: 250 })
    .then(() => (typed = true));
  await expect(async () => {
    await nudge(a);
    expect(await stamp()).not.toBe(before);
  }).toPass({ timeout: 40_000 });
  expect(typed).toBe(false);
  await typing;
  await expect(a.getByText('Saved, encrypted')).toBeVisible();

  await go(a, '/journal');
  await expect(a.getByText('Edited on two devices')).toBeVisible();
  await a
    .getByRole('link', { name: /Sunday notes/ })
    .first()
    .click();
  await a.getByRole('button', { name: 'Review' }).click();
  await expect(a.getByText('Start. Typed on the first device, slowly.')).toBeVisible();
  await expect(a.getByText('Written on the second device.')).toBeVisible();
  await Promise.all([ctxA.close(), ctxB.close()]);
});
