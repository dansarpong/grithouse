import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { requireAuth } from './mail-helpers';
import {
  createAccount,
  localRows,
  putLocal,
  seedAccount,
  serverRows,
  switchTo,
  type Account,
} from './sync-helpers';

// Two devices of one account against the local Supabase stack, edited offline and then reconnected.
requireAuth();

interface HabitRow {
  id: string;
  name: string;
  archived: boolean;
  deleted_at: string | null;
}

const pill = (page: Page) => page.getByTestId('sync-pill').filter({ visible: true });
const today = (page: Page) => page.getByRole('heading', { level: 1, name: 'Today' });
const row = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name},`) });

async function addHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(today(page)).toBeVisible();
}

/** Moves inside the loaded app without a network request, so it works offline. */
async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function habitId(page: Page, a: Account, name: string): Promise<string> {
  let id = '';
  await expect
    .poll(async () => {
      id = (await localRows<HabitRow>(page, a, 'habit')).find((h) => h.name === name)?.id ?? '';
      return id;
    })
    .not.toBe('');
  return id;
}

/** What a device does on opening the app: it pulls what the others sent. */
async function open(page: Page) {
  await page.goto('/');
  await expect(today(page)).toBeVisible();
}

async function synced(page: Page) {
  await expect(pill(page)).toHaveText('Synced', { timeout: 20_000 });
}

async function twoDevices(
  browser: import('@playwright/test').Browser,
  request: import('@playwright/test').APIRequestContext,
  label: string,
) {
  const account = await createAccount(request, label);
  const open = async (): Promise<[BrowserContext, Page]> => {
    const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
    await seedAccount(context, request, account);
    const page = await context.newPage();
    await page.goto('/');
    await expect(today(page)).toBeVisible();
    // Offline steps need the service worker's precache, which a slow runner may not have finished.
    await page.evaluate(() => navigator.serviceWorker.ready);
    return [context, page];
  };
  const [ctxA, a] = await open();
  const [ctxB, b] = await open();
  return { account, ctxA, a, ctxB, b };
}

// eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'one project is enough for two-device sync');
});

test('a new device pulls everything the account has', async ({ browser, request }) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'first');
  await addHabit(a, 'Meditate');
  await addHabit(a, 'Run 5k');
  await row(a, 'Meditate').click();
  await synced(a);
  expect(await serverRows(request, account, 'habit')).toHaveLength(2);

  const ctxC = await browser.newContext({ viewport: { width: 412, height: 915 } });
  await seedAccount(ctxC, request, account);
  const c = await ctxC.newPage();
  await c.goto('/');
  await expect(row(c, 'Meditate')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
  await expect(row(c, 'Run 5k')).toHaveAttribute('aria-pressed', 'false');
  await open(b);
  await expect(row(b, 'Meditate')).toBeVisible({ timeout: 20_000 });
  await Promise.all([ctxA.close(), ctxB.close(), ctxC.close()]);
});

test('tick on one device and untick on the other settle on the later change', async ({
  browser,
  request,
}) => {
  const { ctxA, a, ctxB, b } = await twoDevices(browser, request, 'tick');
  await addHabit(a, 'Meditate');
  await row(a, 'Meditate').click();
  await synced(a);
  await open(b);
  await expect(row(b, 'Meditate')).toHaveAttribute('aria-pressed', 'true', { timeout: 20_000 });
  await synced(b);

  await ctxA.setOffline(true);
  await ctxB.setOffline(true);
  await row(a, 'Meditate').click();
  await expect(row(a, 'Meditate')).toHaveAttribute('aria-pressed', 'false');
  await row(b, 'Meditate').click();
  await expect(row(b, 'Meditate')).toHaveAttribute('aria-pressed', 'false');
  await row(b, 'Meditate').click();
  await expect(row(b, 'Meditate')).toHaveAttribute('aria-pressed', 'true');
  await ctxA.setOffline(false);
  await ctxB.setOffline(false);
  await synced(a);
  await synced(b);
  await open(a);
  await open(b);

  await expect(row(a, 'Meditate')).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 });
  await expect(row(b, 'Meditate')).toHaveAttribute('aria-pressed', 'true');
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('an edit on one device and a delete on the other: the later delete wins and both show it', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'del');
  await addHabit(a, 'Meditate');
  const id = await habitId(a, account, 'Meditate');
  await synced(a);
  await open(b);
  await expect(row(b, 'Meditate')).toBeVisible({ timeout: 20_000 });
  await synced(b);

  await ctxA.setOffline(true);
  await ctxB.setOffline(true);
  await go(a, `/habits/${id}`);
  await a.getByLabel('Name').fill('Meditate daily');
  await a.getByRole('button', { name: 'Save changes' }).click();
  await expect(today(a)).toBeVisible();
  await go(b, `/habits/${id}`);
  await b.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(b.getByRole('status').filter({ hasText: 'archived' })).toBeVisible();
  await go(b, `/habits/${id}`);
  await b.getByRole('button', { name: 'Delete habit' }).click();
  await expect(b.getByRole('status').filter({ hasText: 'deleted' })).toBeVisible();
  await ctxA.setOffline(false);
  await ctxB.setOffline(false);
  await synced(a);
  await synced(b);
  await open(a);
  await open(b);

  await expect
    .poll(async () => (await serverRows<HabitRow>(request, account, 'habit'))[0]?.deleted_at, {
      timeout: 30_000,
    })
    .not.toBeNull();
  await expect(row(a, 'Meditate daily')).toHaveCount(0, { timeout: 30_000 });
  await go(a, '/settings/deleted');
  await expect(a.getByText('Meditate daily')).toBeVisible({ timeout: 20_000 });
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('archive on one device and rename on the other keep both changes', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'arch');
  await addHabit(a, 'Meditate');
  const id = await habitId(a, account, 'Meditate');
  await synced(a);
  await open(b);
  await expect(row(b, 'Meditate')).toBeVisible({ timeout: 20_000 });
  await synced(b);

  await ctxA.setOffline(true);
  await ctxB.setOffline(true);
  await go(a, `/habits/${id}`);
  await a.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(a.getByRole('status').filter({ hasText: 'archived' })).toBeVisible();
  await go(b, `/habits/${id}`);
  await b.getByLabel('Name').fill('Sit quietly');
  await b.getByRole('button', { name: 'Save changes' }).click();
  await expect(today(b)).toBeVisible();
  await ctxA.setOffline(false);
  await ctxB.setOffline(false);
  await synced(a);
  await synced(b);
  await open(a);
  await open(b);

  await expect
    .poll(
      async () => {
        const h = (await serverRows<HabitRow>(request, account, 'habit'))[0];
        return h && `${h.name}|${h.archived}`;
      },
      { timeout: 30_000 },
    )
    .toBe('Sit quietly|true');
  for (const page of [a, b]) {
    await expect
      .poll(
        async () => {
          const h = (await localRows<HabitRow>(page, account, 'habit'))[0];
          return h && `${h.name}|${h.archived}`;
        },
        { timeout: 30_000 },
      )
      .toBe('Sit quietly|true');
  }
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('a restored habit comes back on the other device', async ({ browser, request }) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'restore');
  await addHabit(a, 'Meditate');
  const id = await habitId(a, account, 'Meditate');
  await go(a, `/habits/${id}`);
  await a.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(a.getByRole('status').filter({ hasText: 'archived' })).toBeVisible();
  await go(a, `/habits/${id}`);
  await a.getByRole('button', { name: 'Delete habit' }).click();
  await expect(a.getByRole('status').filter({ hasText: 'deleted' })).toBeVisible();
  await go(a, '/settings/deleted');
  await a.getByRole('button', { name: /Restore/ }).click();
  await expect
    .poll(async () => (await serverRows<HabitRow>(request, account, 'habit'))[0]?.deleted_at, {
      timeout: 30_000,
    })
    .toBeNull();
  await open(b);
  await expect
    .poll(async () => (await localRows<HabitRow>(b, account, 'habit'))[0]?.deleted_at ?? null, {
      timeout: 30_000,
    })
    .toBeNull();
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('an expired access token is refreshed and the sync carries on', async ({
  browser,
  request,
}) => {
  const account = await createAccount(request, 'refresh');
  const context = await browser.newContext();
  await seedAccount(context, request, account);
  const page = await context.newPage();
  let refused = 0;
  await page.route('**/rest/v1/habit?*', async (route) => {
    if (refused++ === 0)
      return route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: '{"message":"JWT expired","code":"PGRST301"}',
      });
    return route.continue();
  });
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect
    .poll(async () => (await serverRows(request, account, 'habit')).length, { timeout: 30_000 })
    .toBe(1);
  expect(refused).toBeGreaterThan(1);
  await context.close();
});

test('a change the server refuses is set aside and the rest still arrives', async ({
  browser,
  request,
}) => {
  const account = await createAccount(request, 'poison');
  const context = await browser.newContext();
  await seedAccount(context, request, account);
  const page = await context.newPage();
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await synced(page);
  const [good] = await localRows<Record<string, unknown> & { updated_hlc: string }>(
    page,
    account,
    'habit',
  );
  const bad = { ...good, id: '0190bbbb-0000-7000-8000-000000000001', name: 'x'.repeat(500) };
  await putLocal(page, account, 'habit', bad, {
    table: 'habit',
    record_id: bad.id,
    op: 'put',
    fields: ['*'],
    hlc: bad.updated_hlc,
    created_at: new Date().toISOString(),
    attempts: 0,
    last_error: null,
  });
  await addHabit(page, 'Run 5k');
  await expect(pill(page)).toHaveText('Synced · 1 not sent', { timeout: 30_000 });
  const names = (await serverRows<HabitRow>(request, account, 'habit')).map((h) => h.name).sort();
  expect(names).toEqual(['Meditate', 'Run 5k']);
  await context.close();
});

test('the same activity source recorded on two devices counts once and nothing is set aside', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'xp');
  const event = (id: string, device: string) => ({
    id,
    user_id: account.id,
    created_hlc: '018f00000000-0000-' + device,
    updated_hlc: '018f00000000-0000-' + device,
    device_id: '0190cccc-0000-7000-8000-00000000000' + device.length,
    deleted_at: null,
    kind: 'task_completed',
    local_date: '2026-12-06',
    ref_id: 'task-1',
  });
  const queue = (row: ReturnType<typeof event>) => ({
    table: 'activity_event',
    record_id: row.id,
    op: 'put',
    fields: ['*'],
    hlc: row.updated_hlc,
    created_at: new Date().toISOString(),
    attempts: 0,
    last_error: null,
  });
  // Ids are global primary keys, so every run needs its own.
  const fresh = () =>
    `0190dddd-${Math.floor(Math.random() * 0xffff)
      .toString(16)
      .padStart(4, '0')}-7000-8000-${Date.now().toString(16).padStart(12, '0')}`;
  const first = event(fresh(), 'a');
  const second = event(fresh(), 'b');
  await putLocal(a, account, 'activity_event', first, queue(first));
  await putLocal(b, account, 'activity_event', second, queue(second));
  // A write wakes the engine, which then sends everything waiting.
  await addHabit(a, 'Meditate');
  await synced(a);
  await addHabit(b, 'Run 5k');
  await synced(b);
  await expect
    .poll(async () => (await serverRows(request, account, 'activity_event')).length)
    .toBe(1);
  await open(a);
  await open(b);
  for (const page of [a, b]) {
    await expect(pill(page)).toHaveText('Synced', { timeout: 20_000 });
    await expect
      .poll(async () => (await localRows(page, account, 'activity_event')).length, {
        timeout: 20_000,
      })
      .toBe(1);
    expect(await localRows(page, account, 'quarantine')).toHaveLength(0);
  }
  await Promise.all([ctxA.close(), ctxB.close()]);
});

test('two tabs of one device send each change once', async ({ browser, request }) => {
  const account = await createAccount(request, 'tabs');
  const context = await browser.newContext();
  await seedAccount(context, request, account);
  const one = await context.newPage();
  const two = await context.newPage();
  const posts: string[] = [];
  await context.route('**/rest/v1/habit?*', (route) => {
    if (route.request().method() === 'POST') posts.push(route.request().postData() ?? '');
    return route.continue();
  });
  await one.goto('/');
  await two.goto('/');
  await expect(today(two)).toBeVisible();
  await addHabit(one, 'Meditate');
  await synced(one);
  await open(two);
  await expect(row(two, 'Meditate')).toBeVisible({ timeout: 20_000 });
  await synced(one);
  expect(posts).toHaveLength(1);
  await context.close();
});

test('signing out and into another account leaves nothing of the first on the second', async ({
  browser,
  request,
}) => {
  const first = await createAccount(request, 'one');
  const second = await createAccount(request, 'two');
  const context = await browser.newContext();
  await seedAccount(context, request, first);
  const page = await context.newPage();
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await synced(page);
  await switchTo(page, request, second);
  await expect(today(page)).toBeVisible();
  await expect(row(page, 'Meditate')).toHaveCount(0);
  await synced(page);
  expect(await serverRows(request, second, 'habit')).toHaveLength(0);
  expect(await serverRows(request, first, 'habit')).toHaveLength(1);
  await context.close();
});

test('a goal, its link and its achieved status reach the other device and the server', async ({
  browser,
  request,
}) => {
  const { account, ctxA, a, ctxB, b } = await twoDevices(browser, request, 'goal');
  await addHabit(a, 'Workout');
  await a.goto('/goals/new');
  await a.getByLabel('Goal', { exact: true }).fill('Get fit by March');
  await a.getByLabel('Target').fill('48');
  await a.getByRole('checkbox', { name: /Workout/ }).check();
  await a.getByRole('button', { name: 'Create goal' }).click();
  await expect(a.getByRole('heading', { name: 'Get fit by March' }).first()).toBeVisible();
  await a.goto('/');
  await row(a, 'Workout').click();
  await expect(a.getByRole('status').filter({ hasText: '+1 → Get fit by March' })).toBeVisible();
  await synced(a);
  await a.goto('/goals');
  await a.getByRole('link', { name: /Get fit by March/ }).click();
  await a.getByRole('button', { name: 'Mark achieved' }).click();
  await expect(a.getByText('Achieved', { exact: true }).first()).toBeVisible();
  await synced(a);

  const goals = await serverRows<{ name: string; status: string; achieved_on: string | null }>(
    request,
    account,
    'goal',
  );
  expect(goals).toHaveLength(1);
  expect(goals[0]).toMatchObject({ name: 'Get fit by March', status: 'achieved' });
  expect(goals[0]!.achieved_on).not.toBeNull();
  expect(await serverRows(request, account, 'habit_goal_link')).toHaveLength(1);
  const events = await serverRows<{ kind: string }>(request, account, 'activity_event');
  expect(events.filter((e) => e.kind === 'goal_achieved')).toHaveLength(1);

  await open(b);
  await b.goto('/goals');
  await b.getByRole('button', { name: /^Achieved/ }).click();
  await expect(b.getByRole('link', { name: /Get fit by March/ })).toBeVisible({ timeout: 20_000 });
  await Promise.all([ctxA.close(), ctxB.close()]);
});
