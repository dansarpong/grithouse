import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
  SUPABASE_URL,
} from './helpers';

// Design requests #90 to #99: read-back cases, laptop toasts, waiting states, not found, unarchive
// with edits, laptop panels and editor states. A stand-in server, no Supabase.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const readBack = (page: Page) => page.locator('.read-back').filter({ visible: true });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const UNKNOWN = '0190aaaa-0000-7000-8000-00000000dead';

async function addHabit(page: Page, name: string, weekly = 0) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (weekly) {
    await page.getByRole('button', { name: 'Times a week' }).click();
    for (let n = 3; n > weekly; n--) await page.getByRole('button', { name: 'Fewer' }).click();
    for (let n = 3; n < weekly; n++) await page.getByRole('button', { name: 'More' }).click();
  } else {
    await page.getByRole('button', { name: 'Daily', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
}

const idOf = async (page: Page, table: 'habit' | 'goal', name: string) =>
  (await readTable<{ id: string; name: string }>(page, table)).find((r) => r.name === name)!.id;

/** A pull that waits until the test lets it answer: the device's first sync stays under way. */
async function holdFirstSync(page: Page) {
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
  return release;
}

test.describe('Goal editor read-back cases (#90 to #92)', () => {
  test('Total and Consistency with every date combination @laptop', async ({ page }) => {
    await addHabit(page, 'Workout', 4);
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Get fit');
    await page.getByRole('checkbox', { name: /Workout/ }).check();
    await page.getByLabel('Target').fill('48');
    await page.getByLabel('Unit').fill('workouts');
    await page.getByLabel('Starts').fill('2027-01-04');
    await page.getByLabel('Ends').fill('2027-03-28');
    await expect(readBack(page)).toContainText(
      'Every tick of Workout counts, from 4 January 2027 to 28 March 2027. Aim: 48 workouts, about 4 a week.',
    );
    await page.getByLabel('Ends').fill('');
    await expect(readBack(page)).toContainText(
      'Every tick of Workout counts, from 4 January 2027. Aim: 48 workouts, no end date.',
    );
    await page.getByLabel('Starts').fill('');
    await page.getByLabel('Ends').fill('2026-11-28');
    await expect(readBack(page)).toContainText(
      'Every tick of Workout counts, from today to 28 November 2026. Aim: 48 workouts.',
    );
    await expect(readBack(page).locator('p.warn')).toContainText(
      'The end date has passed, so nothing more will count. Move it, or leave it to keep the goal as it ended.',
    );

    await page
      .getByRole('radio', { name: /^Consistency/ })
      .first()
      .click();
    await page.getByLabel('Target').fill('10');
    await page.getByLabel('Ends').fill('2027-03-28');
    await expect(readBack(page)).toContainText(
      'Aim: 10 of the 17 weeks from this week to 28 March 2027: 7 weeks to spare.',
    );
    await page.getByLabel('Starts').fill('2027-01-06');
    await page.getByLabel('Ends').fill('2027-03-25');
    await expect(readBack(page)).toContainText(
      'The first week starts on a Wednesday and the last ends on a Thursday, so each asks only for what fits in its days.',
    );
    await page.getByLabel('Target').fill('14');
    const lines = await readBack(page).locator('p').allTextContents();
    expect(lines.at(-1)).toMatch(/^Aim: 14 weeks, but 6 January 2027 to 25 March 2027 holds 12\./);
    expect(lines.at(-2)).toMatch(/^The first week starts on a Wednesday and the last ends/);
    await page.getByLabel('Starts').fill('2027-01-04');
    await page.getByLabel('Ends').fill('2027-01-10');
    await page.getByLabel('Target').fill('1');
    await expect(readBack(page)).toContainText(
      'Aim: the one week from 4 January 2027 to 10 January 2027, so it has to count.',
    );
    await page.getByLabel('Ends').fill('2027-01-01');
    await expect(readBack(page)).not.toContainText('Aim:');
    await expectNoAxeViolations(page);
  });

  test('a single set day and the daily habit read as in P1-GoalReadBackCases @laptop', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Piano');
    await page.getByRole('button', { name: 'Set days' }).click();
    for (const d of ['Mon', 'Wed', 'Thu', 'Fri'])
      await page.getByRole('group', { name: 'Days' }).getByRole('button', { name: d }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
    await page.goto('/goals/new');
    await page
      .getByRole('radio', { name: /^Consistency/ })
      .first()
      .click();
    await expect(
      page.getByText('Tue · its week counts when that day is ticked').filter({ visible: true }),
    ).toBeVisible();
  });

  test('at 320px and 200% text no word splits and nothing runs off the page', async ({ page }) => {
    await addHabit(page, 'Workout', 4);
    await page.goto('/goals/new');
    await page.getByRole('checkbox', { name: /Workout/ }).check();
    await page
      .getByRole('radio', { name: /^Consistency/ })
      .first()
      .click();
    await page.getByLabel('Target').fill('14');
    await page.getByLabel('Starts').fill('2027-01-06');
    await page.getByLabel('Ends').fill('2027-03-25');
    await page.setViewportSize({ width: 320, height: 700 });
    await largeText(page);
    await expect(readBack(page).locator('p.warn')).toBeVisible();
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('Toasts on laptop (#93)', () => {
  test('the toast sits bottom-left of the main column, 16px up, at most 480px, never under a panel @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await addHabit(page, 'Workout');
    await page.getByRole('button', { name: /^Workout,/ }).click();
    const t = page.locator('.toast').first();
    await expect(t).toBeVisible();
    // The toast slides in: measure it once the animation has finished.
    await expect.poll(() => t.evaluate((el) => el.getAnimations().length)).toBe(0);
    const box = (await t.boundingBox())!;
    const col = (await page.locator('.col-main').first().boundingBox())!;
    const vh = page.viewportSize()!.height;
    expect(Math.abs(box.x - col.x)).toBeLessThan(1);
    expect(box.width).toBeLessThanOrEqual(480.5);
    expect(box.width).toBeLessThanOrEqual(col.width + 0.5);
    expect(Math.abs(vh - 16 - (box.y + box.height))).toBeLessThan(2);

    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect.poll(() => dialog.evaluate((el) => el.getAnimations().length)).toBe(0);
    const panel = (await dialog.boundingBox())!;
    await expect
      .poll(async () => {
        const after = (await page.locator('.toast').first().boundingBox())!;
        return after.x + after.width;
      })
      .toBeLessThanOrEqual(panel.x + 0.5);
  });

  test('at 200% text the toast keeps its corner and grows upwards @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await addHabit(page, 'Workout');
    await page.getByRole('button', { name: /^Workout,/ }).click();
    const t = page.locator('.toast').first();
    await expect.poll(() => t.evaluate((el) => el.getAnimations().length)).toBe(0);
    const before = (await t.boundingBox())!;
    await largeText(page);
    await expect.poll(async () => (await t.boundingBox())!.height).toBeGreaterThan(before.height);
    const after = (await t.boundingBox())!;
    expect(Math.abs(after.y + after.height - (before.y + before.height))).toBeLessThan(2);
    expect(after.width).toBeLessThanOrEqual(480.5);
  });

  test('a toast raised under a modal panel waits until it closes @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await addHabit(page, 'Workout');
    await page.getByRole('button', { name: 'Link to goal' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.evaluate(() =>
      document.querySelector<HTMLElement>('[aria-label^="Workout, not done"]')?.click(),
    );
    await page.waitForTimeout(300);
    await expect(toast(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
  });
});

test.describe('Waiting states (#94)', () => {
  test.use({ serviceWorkers: 'block' });

  test('the boot row shows after 300 ms of waiting and goes when the app is there', async ({
    page,
  }) => {
    await page.route(/\/assets\/index-[^/]+\.js$/, async (route) => {
      await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.goto('/', { waitUntil: 'commit' });
    const boot = page.locator('#boot');
    await expect(boot).toBeAttached();
    expect(await boot.evaluate((e) => getComputedStyle(e).visibility)).toBe('hidden');
    await expect(boot).toHaveCSS('visibility', 'visible');
    await expect(boot).toContainText('GritHouse');
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(boot).toHaveCount(0);
  });

  test('a screen on its way: the old one stays, the nav marks the new tab, then only its title', async ({
    page,
  }) => {
    // The 300 ms before the title row shows is the app's own timer: a fake clock makes it fire when the
    // test says so, not when a slow machine happens to get there.
    await page.clock.install();
    await page.goto('/');
    await expect(h1(page, 'Today')).toBeVisible();
    await page.clock.pauseAt(new Date(Date.now() + 60_000));
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/assets\/Goals-[^/]+\.js$/, async (route) => {
      await held;
      await route.continue();
    });
    await page
      .getByRole('navigation', { name: 'Main' })
      .last()
      .getByRole('link', { name: 'Goals' })
      .click();
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(page).toHaveURL(/\/goals$/);
    await expect(
      page.getByRole('navigation', { name: 'Main' }).last().getByRole('link', { name: 'Goals' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.clock.runFor(300);
    await expect(h1(page, 'Goals')).toBeVisible();
    await expect(h1(page, 'Today')).toHaveCount(0);
    await expect(page.locator('[data-wait] .spin, [data-wait] [role="progressbar"]')).toHaveCount(
      0,
    );
    release();
    await expect(page.getByText('A goal gives your habits somewhere to go.')).toBeVisible();
    await expect(h1(page, 'Goals')).toBeFocused();
  });

  test('a sheet opens at once with its title and close, and the body fills in', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(h1(page, 'Today')).toBeVisible();
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route(/\/assets\/HelpSheet-[^/]+\.js$/, async (route) => {
      await held;
      await route.continue();
    });
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    const dialog = page.getByRole('dialog', { name: 'Help · Today' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Help · Today' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: /^Close/ })).toBeVisible();
    await expect(dialog.locator('dl')).toHaveCount(0);
    release();
    await expect(dialog.locator('dl')).toBeVisible();
  });

  test('Today on a new device says it is getting the habits until the first sync ends', async ({
    page,
  }) => {
    const release = await holdFirstSync(page);
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Getting your habits from your account…' }),
    ).toBeVisible();
    await expect(
      page.getByText('This is the first sync on this device. It takes a moment.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add a habit' })).toHaveCount(0);
    await expectNoAxeViolations(page);
    release();
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
  });

  test('a first sync that fails online keeps the heading and says the account cannot be reached', async ({
    page,
  }) => {
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/pull_changes`, (route) =>
      route.fulfill({ status: 503, body: '' }),
    );
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Getting your habits from your account…' }),
    ).toBeVisible();
    await expect(
      page.getByText('Your account can’t be reached right now. GritHouse keeps trying.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add a habit' })).toHaveCount(0);
  });

  test('offline before anything arrived, Today says the habits will appear online', async ({
    page,
    context,
  }) => {
    await holdFirstSync(page);
    await page.goto('/');
    await context.setOffline(true);
    await expect(
      page.getByRole('heading', { name: 'Your habits will appear when this device is online.' }),
    ).toBeVisible();
    await expect(page.getByText('This is the first sync on this device')).toHaveCount(0);
  });
});

test.describe('Not found (#95)', () => {
  test('an unknown address says so, keeps the URL, offers Today and marks no tab @laptop', async ({
    page,
  }) => {
    await page.goto('/foo');
    await expect(page.getByRole('heading', { name: 'This page isn’t here.' })).toBeVisible();
    await expect(page.getByText('The link may be old or mistyped.')).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
    await expect(page).toHaveURL(/\/foo$/);
    await expect(page.locator('nav a[aria-current="page"]')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await page.goto('/goals/x/y');
    await expect(page.getByRole('heading', { name: 'This page isn’t here.' })).toBeVisible();
    await page.getByRole('link', { name: 'Go to Today' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(h1(page, 'Today')).toBeVisible();
  });

  test('signed out, an unknown address offers Go to sign in', async ({ browser }) => {
    const context = await browser.newContext({
      baseURL: `http://localhost:${process.env.E2E_PORT ?? 4173}`,
    });
    const page = await context.newPage();
    await page.goto('/foo');
    await expect(page.getByRole('heading', { name: 'This page isn’t here.' })).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
    await page.getByRole('link', { name: 'Go to sign in' }).click();
    await expect(h1(page, 'Habits that move your goals.')).toBeVisible();
    await context.close();
  });

  test('an unknown habit, goal or goal editor is not here, with no silent redirect @laptop', async ({
    page,
  }) => {
    await page.goto(`/habits/${UNKNOWN}`);
    await expect(page.getByRole('heading', { name: 'This habit isn’t here.' })).toBeVisible();
    await expect(
      page.getByText('It may have been deleted for good, or it belongs to another account.'),
    ).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
    await expect(page.locator('nav a[aria-current="page"]')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Go to Today' }).click();
    await expect(h1(page, 'Today')).toBeVisible();

    await page.goto(`/goals/${UNKNOWN}/edit`);
    await expect(page.getByRole('heading', { name: 'This goal isn’t here.' })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/goals/${UNKNOWN}/edit$`));
    await page.goto(`/goals/${UNKNOWN}`);
    await expect(page.getByRole('heading', { name: 'This goal isn’t here.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to Goals' })).toBeVisible();
  });

  test('a deleted habit or goal says it was deleted and opens Recently deleted on its row @laptop', async ({
    page,
  }) => {
    await addHabit(page, 'Workout');
    await page.goto(`/habits/${await idOf(page, 'habit', 'Workout')}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(toast(page)).toContainText('Workout archived');
    await page.goto(`/habits/${await idOf(page, 'habit', 'Workout')}`);
    await page.getByRole('button', { name: 'Delete habit' }).click();
    await expect(toast(page)).toContainText('Workout deleted');
    const id = (await readTable<{ id: string }>(page, 'habit'))[0]!.id;
    await page.goto(`/habits/${id}`);
    await expect(page.getByRole('heading', { name: 'This habit was deleted.' })).toBeVisible();
    await expect(
      page.getByText(
        '“Workout” is in Recently deleted for 30 more days. Restore it to bring back its history.',
      ),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Open Recently deleted' }).click();
    await expect(page.locator('button.restore').first()).toBeFocused();

    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Get fit');
    await page.getByLabel('Target').fill('5');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByRole('heading', { name: 'Get fit' }).first()).toBeVisible();
    const gid = await idOf(page, 'goal', 'Get fit');
    await page.getByRole('button', { name: 'Drop this goal' }).click();
    await page.getByRole('button', { name: 'Delete goal' }).click();
    await expect(toast(page)).toContainText('Get fit deleted');
    await page.goto(`/goals/${gid}`);
    await expect(page.getByRole('heading', { name: 'This goal was deleted.' })).toBeVisible();
    await page.goto(`/goals/${gid}/edit`);
    await expect(page.getByRole('heading', { name: 'This goal was deleted.' })).toBeVisible();
  });

  test('while the first sync runs an id that is not stored waits behind the title row', async ({
    page,
  }) => {
    const release = await holdFirstSync(page);
    await page.goto(`/habits/${UNKNOWN}`);
    await expect(h1(page, 'Edit habit')).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByRole('heading', { name: 'This habit isn’t here.' })).toHaveCount(0);
    release();
    await expect(page.getByRole('heading', { name: 'This habit isn’t here.' })).toBeVisible();
  });

  test('at 320px and 200% text nothing splits or overflows', async ({ page }) => {
    await page.goto(`/habits/${UNKNOWN}`);
    await expect(page.getByRole('heading', { name: 'This habit isn’t here.' })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 700 });
    await largeText(page);
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('Unarchive with edits (#96)', () => {
  async function archived(page: Page) {
    await addHabit(page, 'Meditate');
    await page.goto(`/habits/${await idOf(page, 'habit', 'Meditate')}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(toast(page)).toContainText('Meditate archived');
    await page.goto(`/habits/${await idOf(page, 'habit', 'Meditate')}`);
    await expect(page.getByRole('button', { name: 'Unarchive habit' })).toBeVisible();
  }

  test('edits, a schedule version from today and the return to Today are one write @laptop', async ({
    page,
  }) => {
    await archived(page);
    await page.getByLabel('Name').fill('Meditate, 10 min');
    await page.getByRole('button', { name: 'Times a week' }).click();
    await page.getByRole('button', { name: 'Unarchive habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(toast(page)).toContainText('Meditate, 10 min is back on Today');
    await expect(toast(page)).toContainText('Counts from today');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toHaveCount(0);
    const [habit] = await readTable<{ name: string; archived: boolean }>(page, 'habit');
    expect(habit).toMatchObject({ name: 'Meditate, 10 min', archived: false });
    const versions = await readTable<{ effective_from: string; rule: string }>(
      page,
      'habit_schedule',
    );
    expect(versions).toHaveLength(2);
    expect(versions.map((v) => v.rule).sort()).toEqual(['daily', 'times_per_week']);
    expect(versions.find((v) => v.rule === 'times_per_week')!.effective_from).toBe('2026-12-06');
  });

  test('an invalid field behaves as Save and leaves the habit archived', async ({ page }) => {
    await archived(page);
    await page.getByLabel('Name').fill('');
    await page.getByRole('button', { name: 'Unarchive habit' }).click();
    await expect(page.getByText('Give the habit a name, like “Read 20 pages”.')).toBeVisible();
    await expect(page.getByLabel('Name')).toBeFocused();
    const [habit] = await readTable<{ archived: boolean }>(page, 'habit');
    expect(habit!.archived).toBe(true);
  });

  test('a failed write is one banner above the button, saves nothing and keeps the fields @laptop', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const w = window as unknown as { failPut?: string };
        if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
        return put.apply(this, args);
      };
    });
    await archived(page);
    await page.getByLabel('Name').fill('Meditate, 10 min');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = 'QuotaExceededError';
    });
    const button = page.getByRole('button', { name: 'Unarchive habit' });
    await button.click();
    const banner = page.getByRole('alert').filter({ hasText: 'This habit wasn’t brought back' });
    await expect(banner).toContainText(
      'this device is out of storage. Free up some space, then tap Unarchive habit again.',
    );
    const b = (await banner.boundingBox())!;
    const k = (await button.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(k.y + 0.5);
    await expect(page.getByLabel('Name')).toHaveValue('Meditate, 10 min');
    const [habit] = await readTable<{ name: string; archived: boolean }>(page, 'habit');
    expect(habit).toMatchObject({ name: 'Meditate', archived: true });
    expect(await readTable(page, 'habit_schedule')).toHaveLength(1);
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = 'DataError';
    });
    await button.click();
    await expect(
      page.getByRole('alert').filter({ hasText: 'couldn’t be brought back on this device' }),
    ).toContainText('Tap Unarchive habit to try again.');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = '';
    });
    await button.click();
    await expect(h1(page, 'Today')).toBeVisible();
  });

  test('at 320px and 200% text the banner and busy button hold', async ({ page }) => {
    await archived(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await largeText(page);
    await expectNoAxeViolations(page);
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});

test.describe('Laptop panels and editor states (#98, #99)', () => {
  test('the Sync panel is the right panel: 400px, non-modal, title row with close @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await page.goto('/');
    await page.getByTestId('sync-pill').filter({ visible: true }).click();
    const panel = page.getByRole('dialog');
    await expect(panel).toBeVisible();
    await expect(panel).toHaveAttribute('aria-modal', 'false');
    const box = (await panel.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(400.5);
    expect(Math.abs(box.x + box.width - page.viewportSize()!.width)).toBeLessThan(2);
    await expect(panel.getByRole('button', { name: 'Close' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a panel that cannot load keeps its title and offers Try again inside it @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await page.route(/\/assets\/HelpSheet-[^/]+\.js$/, (route) => route.abort('failed'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    const panel = page.getByRole('dialog', { name: 'Help · Today' });
    await expect(panel.getByRole('heading', { name: 'Help · Today' })).toBeVisible();
    await expect(panel.getByText('This couldn’t load.')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Try again' })).toBeVisible();
    const box = (await panel.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(400.5);
  });

  test('Export stays in its Settings row: the failure banner above it, Export ready as a toast @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    let fail = true;
    await page.route(/\/assets\/export-[\w-]+\.js/, (route) =>
      fail ? route.abort() : route.continue(),
    );
    await page.goto('/settings');
    await page.getByRole('button', { name: 'JSON' }).click();
    const alert = page.getByRole('alert').filter({ hasText: 'The export couldn’t be made' });
    await expect(alert).toBeVisible();
    const a = (await alert.boundingBox())!;
    const col = (await page.locator('.col-main').first().boundingBox())!;
    expect(a.width).toBeLessThanOrEqual(col.width + 0.5);
    fail = false;
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'CSV' }).click();
    await download;
    await expect(toast(page)).toContainText('Export ready');
  });

  test('a goal editor error keeps the read-back aside in place, and it drops under the form at 200% @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'laptop layout');
    await page.goto('/goals/new');
    await page.getByLabel('Target').fill('48');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Give the goal a name, like “Get fit by March”.')).toBeVisible();
    await expect(page.getByLabel('Goal', { exact: true })).toBeFocused();
    const aside = page.locator('.col-aside').filter({ has: page.locator('.read-back') });
    await expect(aside).toBeVisible();
    expect(await aside.evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
    const form = (await page.locator('.editor-form').boundingBox())!;
    const side = (await aside.boundingBox())!;
    expect(side.x).toBeGreaterThanOrEqual(form.x + form.width - 1);
    await largeText(page);
    await page.setViewportSize({ width: 1024, height: 800 });
    const form2 = (await page.locator('.editor-form').boundingBox())!;
    const side2 = (await aside.boundingBox())!;
    expect(side2.y).toBeGreaterThanOrEqual(form2.y + form2.height - 1);
    expect(await aside.evaluate((e) => getComputedStyle(e).position)).not.toBe('sticky');
  });
});
