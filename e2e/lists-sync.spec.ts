import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { requireAuth } from './mail-helpers';
import { turnListsOn } from './helpers';
import { createAccount, localRows, seedAccount, serverRows, type Account } from './sync-helpers';

// Two devices of one account against the local Supabase stack: Reading and Ideas items merge field by field.
requireAuth();

const pill = (page: Page) => page.getByTestId('sync-pill').filter({ visible: true });

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for two-device sync');
});

interface Item {
  id: string;
  title: string;
  status: string;
  finished_on: string | null;
  deleted_at: string | null;
}

/** A device pulls when it comes online or is shown: the nudge a test sends instead of waiting for the poll. */
const nudge = (page: Page) => page.evaluate(() => dispatchEvent(new Event('online')));
const itemsOf = (page: Page, a: Account) => localRows<Item>(page, a, 'list_item');

async function devices(
  browser: import('@playwright/test').Browser,
  request: import('@playwright/test').APIRequestContext,
) {
  const account = await createAccount(request, 'lists');
  const open = async (): Promise<[BrowserContext, Page]> => {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
    await seedAccount(context, request, account);
    const page = await context.newPage();
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await turnListsOn(page, account.id);
    await page.goto('/lists/reading');
    await expect(page.getByRole('heading', { level: 1, name: 'Reading' })).toBeVisible();
    return [context, page];
  };
  const [ctxA, a] = await open();
  const [ctxB, b] = await open();
  return { account, ctxA, a, ctxB, b };
}

async function settled(page: Page) {
  await expect(pill(page)).toHaveText('Synced', { timeout: 20_000 });
}

test('title on one device and status on the other both stay; a delete elsewhere shows the banner', async ({
  browser,
  request,
}) => {
  test.setTimeout(120_000);
  const { account, ctxA, a, ctxB, b } = await devices(browser, request);
  try {
    await a.getByRole('button', { name: 'Add book' }).click();
    await a.getByRole('dialog', { name: 'Add book' }).getByLabel('Title').fill('Atomic Habits');
    await a
      .getByRole('dialog', { name: 'Add book' })
      .getByRole('button', { name: 'Add book' })
      .click();
    await settled(a);
    await expect
      .poll(
        async () => {
          await nudge(b);
          return (await itemsOf(b, account)).length;
        },
        { timeout: 30_000 },
      )
      .toBe(1);
    await expect(b.getByRole('link', { name: 'Atomic Habits, next' })).toBeVisible({
      timeout: 20_000,
    });

    // B edits offline while A edits another field.
    await ctxB.setOffline(true);
    await b.getByRole('link', { name: 'Atomic Habits, next' }).click();
    await b.getByRole('button', { name: 'Reading now' }).click();
    await b.getByRole('button', { name: 'Save' }).click();
    await expect(b.getByRole('link', { name: 'Atomic Habits, reading now' })).toBeVisible();
    await a.getByRole('link', { name: 'Atomic Habits, next' }).click();
    await a.getByLabel('Title').fill('Atomic Habits 2');
    await a.getByRole('button', { name: 'Save' }).click();
    await settled(a);
    await ctxB.setOffline(false);
    await expect
      .poll(
        async () => {
          await nudge(b);
          return (await itemsOf(b, account))[0]?.title;
        },
        { timeout: 40_000 },
      )
      .toBe('Atomic Habits 2');
    expect((await itemsOf(b, account))[0]!.status).toBe('now');
    await settled(b);
    await expect
      .poll(
        async () => {
          await nudge(a);
          return (await itemsOf(a, account))[0]?.status;
        },
        { timeout: 40_000 },
      )
      .toBe('now');
    const server = await serverRows<Item>(request, account, 'list_item');
    expect([server[0]!.title, server[0]!.status]).toEqual(['Atomic Habits 2', 'now']);

    // B has the book open; A deletes it.
    await b.getByRole('link', { name: 'Atomic Habits 2, reading now' }).click();
    await expect(b.getByLabel('Title')).toHaveValue('Atomic Habits 2');
    await a.getByRole('link', { name: 'Atomic Habits 2, reading now' }).click();
    await a.getByRole('button', { name: 'Delete book' }).click();
    await settled(a);
    await expect
      .poll(
        async () => {
          await nudge(b);
          return b.getByText('This book was deleted on another device.').count();
        },
        { timeout: 40_000 },
      )
      .toBe(1);
    await b.getByRole('button', { name: 'Restore' }).click();
    await expect(b.getByText('This book was deleted on another device.')).toBeHidden();
    await settled(b);
    await expect
      .poll(
        async () => {
          await nudge(a);
          return (await itemsOf(a, account))[0]?.deleted_at;
        },
        { timeout: 40_000 },
      )
      .toBeNull();
  } finally {
    await ctxA.close();
    await ctxB.close();
  }
});
