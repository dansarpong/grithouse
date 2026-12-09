import { expect, test, type Page, type Route } from '@playwright/test';
import { expectNoAxeViolations, seedSession, SUPABASE_URL, USER } from './helpers';

// The pill and its sheet in every state of P1-SyncStates and P1-SyncEdgeStates, against a stand-in
// server that fails in the ways the real one does. No Supabase needed.

const pill = (page: Page) => page.getByTestId('sync-pill').filter({ visible: true });
const sheet = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });

async function addHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

const fact = (dialog: ReturnType<Page['getByRole']>, label: string) =>
  dialog.locator('.fact').filter({ hasText: label });

test.beforeEach(async ({ page }) => {
  await seedSession(page);
});

test('Synced: last synced and who is signed in, then nothing waiting', async ({ page }) => {
  await page.goto('/');
  await expect(pill(page)).toHaveText('Synced');
  await pill(page).click();
  const s = sheet(page, 'Synced');
  await expect(fact(s, 'Last synced')).toContainText('Just now');
  await expect(fact(s, 'Signed in as')).toContainText(USER.email);
  await expect(s.locator('.fact')).toHaveCount(2);
  await expectNoAxeViolations(page);
});

test('the first sync of a device is "Syncing" and says it is copying everything', async ({
  page,
}) => {
  let release!: () => void;
  const held = new Promise<void>((r) => (release = r));
  await page.route(`${SUPABASE_URL}/rest/v1/rpc/pull_changes`, async (route) => {
    await held;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"now":"2026-12-06T10:00:00.000000Z","rows":[]}',
    });
  });
  await page.goto('/');
  await expect(pill(page)).toHaveText('Syncing');
  await pill(page).click();
  const s = sheet(page, 'Syncing');
  await expect(
    s.getByText(
      'Copying everything from your account to this device for the first time. You can use the app meanwhile.',
    ),
  ).toBeVisible();
  await expect(s.locator('.fact')).toHaveCount(1);
  await expect(fact(s, 'Last synced')).toContainText('Not yet');
  // The sheet updates in place when the state changes while it is open.
  release();
  await expect(sheet(page, 'Synced')).toBeVisible();
});

test('offline with changes waiting counts them; coming back online sends them', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await expect(pill(page)).toHaveText('Synced');
  // The other screens load on the first press: let them arrive before the network goes.
  await page.keyboard.press('Shift');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);
  await expect(pill(page)).toHaveText('Offline');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Offline · 2 waiting');
  await pill(page).click();
  const s = sheet(page, 'Offline');
  await expect(
    s.getByText(
      'Keep ticking as usual. Your changes are saved on this phone and will sync the next time it’s online. Nothing is lost.',
    ),
  ).toBeVisible();
  await expect(fact(s, 'Waiting to sync')).toContainText('2 changes');
  await expect(fact(s, 'Last synced')).toBeVisible();
  await context.setOffline(false);
  await expect(sheet(page, 'Synced')).toBeVisible();
  await expect(pill(page)).toHaveText('Synced');
});

test('offline with nothing waiting is just "Offline"', async ({ page, context }) => {
  await page.goto('/');
  await expect(pill(page)).toHaveText('Synced');
  await context.setOffline(true);
  await expect(pill(page)).toHaveText('Offline');
  await pill(page).click();
  const s = sheet(page, 'Offline');
  await expect(
    s.getByText(
      'This device is offline. Anything you log is saved here and syncs the next time it’s online.',
    ),
  ).toBeVisible();
  await expect(s.locator('.fact')).toHaveCount(1);
  await context.setOffline(false);
});

test('a server that is not answering keeps "Saved on this phone" and says when it tries again', async ({
  page,
}) => {
  await page.route(`${SUPABASE_URL}/rest/v1/**`, (route) =>
    route.fulfill({ status: 503, body: '' }),
  );
  await page.route(`${SUPABASE_URL}/rest/v1/rpc/pull_changes`, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: '{"now":"2026-12-06T10:00:00.000000Z","rows":[]}',
    }),
  );
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Saved on this phone');
  await pill(page).click();
  const s = sheet(page, 'Saved on this phone');
  await expect(
    s.getByText(
      'Everything is saved here. Your account isn’t answering right now, so GritHouse will try again on its own.',
    ),
  ).toBeVisible();
  await expect(fact(s, 'Waiting to sync')).toContainText('2 changes');
  await expect(fact(s, 'Next try')).toContainText(/^Next tryIn \d+ s$/);
  await expect(fact(s, 'Last synced')).not.toContainText('Not yet');
  await expectNoAxeViolations(page);
});

test('a clock more than a day off names the clock and the fix', async ({ page }) => {
  await page.route(`${SUPABASE_URL}/rest/v1/habit*`, (route: Route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        code: '23514',
        message: 'new row for relation "habit" violates check constraint "habit_created_hlc_check"',
      }),
    }),
  );
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Saved on this phone');
  await pill(page).click();
  const s = sheet(page, 'Saved on this phone');
  await expect(
    s.getByText(
      'This phone’s clock is more than a day off, so your account can’t take its changes yet. Set the date and time to automatic in the phone’s settings. Everything is saved here meanwhile.',
    ),
  ).toBeVisible();
});

test('changes the server will not take are set aside and the rest syncs', async ({ page }) => {
  await page.route(`${SUPABASE_URL}/rest/v1/habit?*`, (route: Route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({
        code: '23514',
        message: 'new row for relation "habit" violates check constraint "habit_name_check"',
      }),
    }),
  );
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Synced · 1 not sent');
  await pill(page).click();
  const s = sheet(page, 'Synced, except 1 change');
  await expect(
    s.getByText(
      '1 change couldn’t be sent to your account. It’s kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries it again after each update.',
    ),
  ).toBeVisible();
  await expect(fact(s, 'Not sent')).toContainText('1 change');
  await expect(fact(s, 'Last synced')).toBeVisible();
  await expect(s.getByRole('button', { name: /retry|try again/i })).toHaveCount(0);
  // Still on Today and still on the device.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /^Meditate,/ })).toBeVisible();
});

test('Settings has a Sync row that opens the sheet, with the pill’s words and last synced', async ({
  page,
}) => {
  await page.goto('/settings');
  const row = page.getByTestId('settings-sync');
  await expect(row).toContainText('Sync');
  await expect(row).toContainText('Synced');
  await expect(row).toContainText('Just now');
  await row.click();
  await expect(sheet(page, 'Synced')).toBeVisible();
  await expectNoAxeViolations(page);
});

test('a deliberate sign-out in one tab leaves no "signed out" note and no address in the other', async ({
  page,
  context,
}) => {
  await page.route(`${SUPABASE_URL}/rest/v1/habit?*`, (route: Route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' }),
  );
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Saved on this phone');
  const other = await context.newPage();
  await seedSession(other);
  await other.route(`${SUPABASE_URL}/rest/v1/habit?*`, (route: Route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' }),
  );
  await other.goto('/');
  await expect(other.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
  ).toBeVisible();
  await expect(
    other.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
  ).toBeVisible();
  await expect(other.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
  await expect(other.getByLabel('Email')).toHaveValue('');
  await expect(page.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
});

test('a sign-out flag that lands after the broadcast still leaves no note and no address', async ({
  page,
  context,
}) => {
  const down = (route: Route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' });
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === 'gh.signed-out') {
        setTimeout(() => set.call(this, k, v), 1500);
        return;
      }
      set.call(this, k, v);
    };
  });
  await page.route(`${SUPABASE_URL}/rest/v1/habit?*`, down);
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await expect(pill(page)).toHaveText('Saved on this phone');
  const other = await context.newPage();
  await seedSession(other);
  await other.route(`${SUPABASE_URL}/rest/v1/habit?*`, down);
  await other.goto('/');
  await expect(other.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();

  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(
    other.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
  ).toBeVisible();
  await other.waitForFunction(() => localStorage.getItem('gh.signed-out'));
  await expect(other.getByRole('status').filter({ hasText: /\S/ })).toHaveCount(0);
  await expect(other.getByLabel('Email')).toHaveValue('');
  expect(await other.evaluate(() => localStorage.getItem('gh.session-ended'))).toBeNull();
});
