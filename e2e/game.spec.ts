import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { expectGame, gameGroup, setGame } from './game-level';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  patchRows,
  readTable,
  seedSession,
  splitWords,
  USER,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
  trackPulls(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const row = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: new RegExp(`^${name},`) });
const level = (page: Page) => page.locator('.level-line').filter({ visible: true });
const mood = (page: Page) => page.getByRole('group', { name: 'Mood' }).filter({ visible: true });
const energyButton = (page: Page) => page.locator('.mood-energy').filter({ visible: true });

async function addHabit(page: Page, name: string, often = 'Times a week') {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: often, exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** Creates a goal and waits until it (and its link) are in IndexedDB. */
async function addGoal(page: Page, name: string, target: string, link = false): Promise<string> {
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill(name);
  await page.getByLabel('Target').fill(target);
  if (link) await page.getByRole('checkbox', { name: /Stretch/ }).check();
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByRole('heading', { name }).first()).toBeVisible();
  await expect
    .poll(async () =>
      (await readTable<{ name: string }>(page, 'goal')).some((g) => g.name === name),
    )
    .toBe(true);
  if (link)
    await expect.poll(async () => (await readTable(page, 'habit_goal_link')).length).toBe(1);
  return page.url();
}

/** A habit that wants `times` ticks a week, made through the editor. */
async function addWeekly(page: Page, name: string, times: number) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Times a week', exact: true }).click();
  for (let n = 3; n > times; n--) await page.getByRole('button', { name: 'Fewer' }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** Waits for the first sync to have set this device's level mark: a level-up is judged against it. */
async function seeded(page: Page) {
  await expect
    .poll(async () =>
      (await readTable<{ key: string }>(page, 'meta')).some((m) => m.key === 'level_seen'),
    )
    .toBe(true);
}

/** The token every complete pull leaves in meta: a new one means a pull finished since. */
const metaOf = async (page: Page, key: string) =>
  (await readTable<{ key: string; value: unknown }>(page, 'meta')).find((m) => m.key === key)
    ?.value;

const pulledToken = async (page: Page) =>
  (await readTable<{ key: string; value: unknown }>(page, 'meta')).find(
    (m) => m.key === 'last_pulled',
  )?.value;

/** The pulls this page's current load has had answered (the stubbed pull_changes). */
const loads = new WeakMap<Page, { pulls: number }>();
function trackPulls(page: Page) {
  const load = { pulls: 0 };
  loads.set(page, load);
  page.on(
    'request',
    (r) => r.isNavigationRequest() && r.frame() === page.mainFrame() && (load.pulls = 0),
  );
  page.on('response', (r) => r.url().includes('/rpc/pull_changes') && load.pulls++);
}

/** Rows written straight into IndexedDB (older than the strip can log), then a reload. */
async function injectRows(
  page: Page,
  table: string,
  rows: Record<string, unknown>[],
  welcomeSeen: string | null = null,
) {
  // Let this load's first pull finish. The token alone can't say it did (an earlier load left
  // one); a pull landing after the rows would judge Welcome back on them and mark it seen before
  // the reload.
  const load = loads.get(page);
  if (load) await expect.poll(() => load.pulls).toBeGreaterThan(0);
  else await expect.poll(() => pulledToken(page)).toBeDefined();
  await expect
    .poll(async () => {
      const token = await pulledToken(page);
      await page.waitForTimeout(250);
      return token === (await pulledToken(page));
    })
    .toBe(true);
  const before = await pulledToken(page);
  await page.evaluate(
    ({ name, table, rows, user, at, seen }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction([table, 'meta'], 'readwrite');
          if (seen) tx.objectStore('meta').put({ key: 'welcome_seen', value: seen });
          rows.forEach((r, i) => {
            const stamp = `${(at + i).toString(16).padStart(12, '0')}-0000-e2e`;
            tx.objectStore(table).put({
              id: `0190bbbb-0000-7000-8000-${table.length}${String(i).padStart(11, '0')}`,
              user_id: user,
              created_hlc: stamp,
              updated_hlc: stamp,
              device_id: 'e2e',
              deleted_at: null,
              ...r,
            });
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    {
      name: `grithouse-${USER.id}`,
      table,
      rows,
      user: USER.id,
      at: FIXED_NOW.getTime() - 86_400_000,
      seen: welcomeSeen,
    },
  );
  await page.reload();
  await expect.poll(() => pulledToken(page)).not.toBe(before);
}

/** Welcome back is marked seen for these days unless `welcome` is true (the Welcome back tests). */
const injectTicks = (page: Page, habitId: string, dates: string[], welcome = false) =>
  injectRows(
    page,
    'checkin',
    dates.map((d) => ({ habit_id: habitId, local_date: d, value: 1, action: 'add' })),
    welcome ? null : [...dates].sort().at(-1)!,
  );

const habitId = async (page: Page, name: string) =>
  (await readTable<{ id: string; name: string }>(page, 'habit')).find((h) => h.name === name)!.id;

/** Counts calls to navigator.vibrate. */
async function spyVibrate(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { buzzes: unknown[] };
    w.buzzes = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (p: unknown) => (w.buzzes.push(p), true),
    });
  });
}
const buzzes = (page: Page) =>
  page.evaluate(() => (window as unknown as { buzzes: unknown[] }).buzzes);

/** Makes writes to one store fail. */
async function failStore(page: Page, store: string) {
  await page.addInitScript((storeName) => {
    const w = window as unknown as { failPut?: string | null };
    for (const m of ['put', 'add'] as const) {
      const orig = IDBObjectStore.prototype[m];
      IDBObjectStore.prototype[m] = function (...args: Parameters<typeof orig>) {
        if (this.name === storeName && w.failPut) throw new DOMException('no', w.failPut);
        return orig.apply(this, args);
      };
    }
  }, store);
}
const failWith = (page: Page, name: string | null) =>
  page.evaluate((n) => ((window as unknown as { failPut?: string | null }).failPut = n), name);

const FULL_MOOD = 'This device is out of storage. Free up some space, then tap it again.';
const OTHER_MOOD = 'That change wasn’t saved on this device. Tap it again to try again.';

async function forgetMeta(page: Page, keys: string[]) {
  await page.evaluate(
    ({ name, keys }) =>
      new Promise<void>((resolve) => {
        const open = indexedDB.open(name);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('meta', 'readwrite');
          for (const k of keys) tx.objectStore('meta').delete(k);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    { name: `grithouse-${USER.id}`, keys },
  );
}

test.describe('XP and the level line', () => {
  test('Today shows the level line and the mood scale above the habits @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await expect(level(page)).toHaveCount(1);
    await expect(level(page)).toHaveAccessibleName('Level 1 · Starter, 0 of 100 XP');
    await expect(level(page).locator('.level-name')).toHaveText('Level 1 · Starter');
    await expect(level(page).locator('.level-xp')).toHaveText('0 / 100 XP');
    await expect(level(page)).toHaveAttribute('href', '/settings');
    await expect(mood(page).getByRole('button')).toHaveCount(5);
    await expect(mood(page).getByRole('button')).toHaveText([
      '1Rough',
      '2Low',
      '3Okay',
      '4Good',
      '5Great',
    ]);
    const l = (await level(page).boundingBox())!;
    const m = (await mood(page).boundingBox())!;
    const h = (await page.locator('.habit-list').boundingBox())!;
    if (isMobile) {
      // Under the title: level line, then the mood scale, then the habits.
      expect(l.y).toBeLessThan(m.y);
      expect(m.y).toBeLessThan(h.y);
    } else {
      // On a laptop both live in the aside, to the right of the list.
      expect(l.x).toBeGreaterThan(h.x + h.width - 1);
      expect(m.x).toBeGreaterThan(h.x + h.width - 1);
    }
    // 3px signal bar under the line, 56px mood buttons.
    expect((await level(page).locator('.bar').boundingBox())!.height).toBe(3);
    expect(
      (await mood(page).getByRole('button').first().boundingBox())!.height,
    ).toBeGreaterThanOrEqual(56);
    await expectNoAxeViolations(page);
    await level(page).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });

  test('a tick earns 10, the toast says so, and Undo and a second tick take and add nothing', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    // The day was counted already: no chip, and the line doesn't move.
    await expect(toast(page).locator('.toast-xp')).toHaveCount(0);
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    await page.reload();
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    expect(
      (await readTable<{ action: string }>(page, 'checkin')).map((c) => c.action).sort(),
    ).toEqual(['add', 'add', 'remove']);
  });

  test('a tick on a linked habit earns 15, and unlinking the same day takes nothing away', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const goalUrl = await addGoal(page, 'Get fit', '48', true);
    await page.goto('/');
    await seeded(page);
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+15 XP');
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
    // Unlink through the goal's editor: the app closes the link today.
    await page.goto(goalUrl);
    await page.getByRole('link', { name: 'Edit goal' }).click();
    await page.getByRole('checkbox', { name: /Stretch/ }).uncheck();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { name: 'Get fit' }).first()).toBeVisible();
    const [link] = await readTable<{ unlinked_on: string | null }>(page, 'habit_goal_link');
    expect(link!.unlinked_on).toBe('2026-12-06');
    await page.goto('/');
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
  });

  test('a habit made in this session earns its weekly bonus at once, and a level-up follows', async ({
    page,
  }) => {
    await page.goto('/');
    await seeded(page);
    for (const name of ['Stretch', 'Read']) {
      await addWeekly(page, name, 1);
      await row(page, name).click();
      if (name === 'Stretch') {
        await expect(toast(page).locator('.toast-xp')).toHaveText('+60 XP');
        await expect(level(page).locator('.level-xp')).toHaveText('60 / 100 XP');
      }
    }
    // 120 XP: Level 2, with the second tick's toast held until the screen closes.
    const dialog = page.getByRole('dialog', { name: 'Level 2 reached' });
    await expect(dialog).toBeVisible();
    await expect(toast(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+60 XP');
    await page.reload();
    await expect(level(page).locator('.level-xp')).toHaveText('120 / 260 XP');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('raising the weekly target in the habit editor keeps the 50', async ({ page }) => {
    await page.goto('/');
    await seeded(page);
    await addWeekly(page, 'Stretch', 1);
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+60 XP');
    const id = await habitId(page, 'Stretch');
    await page.goto(`/habits/${id}`);
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    const versions = await readTable<{ times_per_week: number }>(page, 'habit_schedule');
    expect(versions.map((v) => v.times_per_week).sort()).toEqual([1, 2]);
    await expect(level(page).locator('.level-xp')).toHaveText('60 / 100 XP');
    await page.reload();
    await expect(level(page).locator('.level-xp')).toHaveText('60 / 100 XP');
  });

  test('cancelling a pending week-start change keeps the XP its short week paid', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-09T10:00:00Z'));
    await page.goto('/');
    await addHabit(page, 'Stretch', 'Daily');
    const id = await habitId(page, 'Stretch');
    await patchRows(page, 'habit_schedule', { effective_from: '2026-12-07' });
    await injectTicks(page, id, ['2026-12-07', '2026-12-08', '2026-12-09']);
    const xp = level(page).locator('.level-xp');
    await expect(xp).toHaveText('30 / 100 XP');
    await page.goto('/appearance/week-start');
    await page.getByRole('radio', { name: 'Thursday' }).check();
    await page.getByRole('button', { name: 'Start weeks on Thursday' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Weeks now start on Thursday' }),
    ).toBeVisible();
    await page.goto('/');
    await expect(xp).toHaveText('80 / 100 XP');
    await page.goto('/appearance/week-start');
    await page.getByRole('radio', { name: 'Monday' }).check();
    await page.getByRole('button', { name: 'Keep weeks starting on Monday' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Weeks still start on Monday' }),
    ).toBeVisible();
    await page.goto('/');
    await expect(xp).toHaveText('80 / 100 XP');
  });

  test('hitting the weekly target adds 50 once, and undoing it keeps them', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const id = await habitId(page, 'Stretch');
    await patchRows(page, 'habit_schedule', { effective_from: '2026-11-30' });
    await injectTicks(page, id, ['2026-12-04', '2026-12-05']);
    await expect(level(page).locator('.level-xp')).toHaveText('20 / 100 XP');
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+60 XP');
    await expect(level(page).locator('.level-xp')).toHaveText('80 / 100 XP');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('80 / 100 XP');
    await page.reload();
    await expect(level(page).locator('.level-xp')).toHaveText('80 / 100 XP');
  });

  test('levels get harder: 100 XP is level 2, and 260 is level 3', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const id = await habitId(page, 'Stretch');
    const days = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10),
      );
    await injectTicks(page, id, days(10));
    await expect(level(page).locator('.level-name')).toHaveText('Level 2 · Starter');
    await expect(level(page).locator('.level-xp')).toHaveText('100 / 260 XP');
    // The bar draws the label's own ratio: total over the next threshold.
    const fill = async () =>
      level(page)
        .locator('.bar i')
        .evaluate(
          (el) =>
            el.getBoundingClientRect().width / el.parentElement!.getBoundingClientRect().width,
        );
    expect(await fill()).toBeCloseTo(100 / 260, 2);
    await injectTicks(page, id, days(26));
    await expect(level(page).locator('.level-name')).toHaveText('Level 3 · Regular');
    await expect(level(page).locator('.level-xp')).toHaveText('260 / 480 XP');
  });
});

test.describe('Level up', () => {
  const NINE = Array.from({ length: 9 }, (_, i) => `2026-11-${20 + i}`);

  test('crossing a level opens the screen with its sentence, a longer buzz, and Esc returns to the tick @laptop', async ({
    page,
    isMobile,
  }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await expect(level(page).locator('.level-xp')).toHaveText('90 / 100 XP');
    await row(page, 'Stretch').click();
    const dialog = page.getByRole('dialog', { name: 'Level 2 reached' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Starter')).toBeVisible();
    await expect(dialog.locator('.lu-n')).toHaveText('2');
    await expect(dialog).toContainText(
      '100 XP. It came from 10 ticks over 17 days. XP never goes down.',
    );
    // Focus starts on the heading, so the bar, the close button and the number are in view (#78).
    await expect(dialog.getByRole('heading', { name: 'Level 2, Starter' })).toBeFocused();
    expect(await buzzes(page)).toEqual([10, [30, 60, 30]]);
    // The tick's toast waits for the screen to close (#80) and the page behind can't be reached.
    await expect(toast(page)).toHaveCount(0);
    expect(
      await page
        .locator('.shell')
        .first()
        .evaluate((el) => (el as HTMLElement).inert),
    ).toBe(true);
    const box = (await dialog.boundingBox())!;
    const vp = page.viewportSize()!;
    expect(box.x).toBe(0);
    expect(box.width).toBe(vp.width);
    expect(box.height).toBeGreaterThanOrEqual(vp.height);
    const n = await dialog.locator('.lu-n').evaluate((el) => getComputedStyle(el).fontSize);
    expect(n).toBe(isMobile ? '200px' : '280px');
    // The fade blends the ground with the page: check the contrast once it has settled.
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(row(page, 'Stretch')).toBeFocused();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
  });

  test('at 320 px and 200% text the bar, the close button and the number are in view', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await row(page, 'Stretch').click();
    const dialog = page.getByRole('dialog', { name: 'Level 2 reached' });
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(await dialog.evaluate((el) => el.scrollTop)).toBe(0);
    const n = dialog.locator('.lu-n');
    expect(await n.evaluate((el) => getComputedStyle(el).fontSize)).toBe('200px');
    for (const part of [
      dialog.getByRole('button', { name: 'Close' }),
      n,
      dialog.locator('.lu-name'),
    ]) {
      const b = (await part.boundingBox())!;
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(700);
    }
    expect(await splitWords(page, '.level-up')).toEqual([]);
    await expectNoHorizontalOverflow(page);
    await page.keyboard.press('Escape');
    await expect(row(page, 'Stretch')).toBeFocused();
  });

  test('Back to today closes it and returns to the tick', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await row(page, 'Stretch').click();
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(row(page, 'Stretch')).toBeFocused();
    await expect(level(page).locator('.level-name')).toHaveText('Level 2 · Starter');
    // The level is reached once: another tick or an undo doesn't open it again.
    // The held toast shows now, with its XP and Undo.
    await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(toast(page).locator('.toast-xp')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Back while the Level-up is open shows the held toast with its XP and Undo', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await row(page, 'Stretch').click();
    await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toBeVisible();
    await expect(toast(page)).toHaveCount(0);
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
    // The full hold, not what was left of one: still there well after a short one would have gone.
    await page.waitForTimeout(2500);
    await expect(toast(page).locator('.toast-xp')).toBeVisible();
  });

  test.describe('with the file blocked', () => {
    // A service worker answers requests `page.route` can't abort.
    test.use({ serviceWorkers: 'block' });
    test('a level-up file that cannot load still leaves the tick its toast, chip and Undo', async ({
      page,
    }) => {
      await page.goto('/');
      await addHabit(page, 'Stretch');
      await injectTicks(page, await habitId(page, 'Stretch'), NINE);
      await page.route('**/assets/game-write-*.js', (route) => route.abort());
      await row(page, 'Stretch').click();
      await expect(toast(page)).toContainText('Stretch done');
      await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
      await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    const meta = async (page: Page) => {
      try {
        return (await readTable<{ key: string; value: unknown }>(page, 'meta'))
          .filter((m) => m.key === 'level_seen' || m.key === 'level_pending')
          .map((m) => `${m.key}=${m.value}`)
          .sort();
      } catch {
        // A navigation is under way: the poll asks again.
        return [];
      }
    };

    test('a level-up file that fails stays pending, silent on the next opens, and shows once it loads', async ({
      page,
    }) => {
      await page.goto('/');
      await addHabit(page, 'Stretch');
      await injectTicks(page, await habitId(page, 'Stretch'), NINE);
      let blocked = true;
      await page.route('**/assets/LevelUp-*.js', (route) =>
        blocked ? route.abort() : route.continue(),
      );
      await page.evaluate(() => ((window as unknown as { firstLoad?: boolean }).firstLoad = true));
      await row(page, 'Stretch').click();
      await expect.poll(() => meta(page)).toEqual(['level_pending=2', 'level_seen=1']);
      // The tick's own screen failed and reloaded the page once (wait for that reload to land);
      // the offer at the next open is silent: no error screen, no dialog, nothing lost.
      await expect
        .poll(() =>
          page
            .evaluate(
              () =>
                !(window as unknown as { firstLoad?: boolean }).firstLoad &&
                sessionStorage.getItem('gh.chunk-reload') !== null,
            )
            .catch(() => false),
        )
        .toBe(true);
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.waitForTimeout(800);
      await expect(page.locator('.lf-title')).toHaveCount(0);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await meta(page)).toEqual(['level_pending=2', 'level_seen=1']);
      blocked = false;
      await page.reload();
      await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toBeVisible();
      await expect.poll(() => meta(page)).toEqual(['level_seen=2']);
      await page.getByRole('button', { name: 'Close' }).click();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.waitForTimeout(500);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });

    test('a game-write file that fails loses no level: the next open on Today shows it, as it was reached', async ({
      page,
    }) => {
      await page.goto('/');
      await addHabit(page, 'Stretch');
      await addHabit(page, 'Read');
      await injectTicks(page, await habitId(page, 'Stretch'), NINE);
      let blocked = true;
      await page.route('**/assets/game-write-*.js', (route) =>
        blocked ? route.abort() : route.continue(),
      );
      await row(page, 'Stretch').click();
      await expect(toast(page)).toContainText('Stretch done');
      await expect.poll(() => meta(page)).toEqual(['level_pending=2', 'level_seen=1']);
      // More XP after the crossing: the screen still describes level 2 as it was reached.
      await row(page, 'Read').click();
      await expect(toast(page)).toContainText('Read done');
      await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(11);
      // Not on Today at the next open: it stays pending.
      await page.goto('/habits');
      await expect(page.getByRole('link', { name: 'Stretch' }).first()).toBeVisible();
      blocked = false;
      await page.waitForTimeout(500);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await meta(page)).toEqual(['level_pending=2', 'level_seen=1']);
      await page.goto('/');
      const dialog = page.getByRole('dialog', { name: 'Level 2 reached' });
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.lu-line')).toContainText('100 XP.');
      await expect.poll(() => meta(page)).toEqual(['level_seen=2']);
      await dialog.getByRole('button', { name: 'Close' }).click();
      await page.reload();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.waitForTimeout(500);
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  });

  test('the level-up buzz comes when the screen opens, after the Mood saved sheet', async ({
    page,
  }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await injectRows(page, 'mood_checkin', [{ local_date: '2026-11-21', mood: 3, energy: null }]);
    await seeded(page);
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mood saved' })).toBeVisible();
    expect(await buzzes(page)).not.toContainEqual([30, 60, 30]);
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toBeVisible();
    await expect.poll(() => buzzes(page)).toContainEqual([30, 60, 30]);
  });

  test('never opens with the game off, and the buzz follows Haptics only', async ({ page }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/');
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    // Only the tick's own 10 ms buzz.
    expect(await buzzes(page)).toEqual([10]);
  });

  test('Change game settings goes to Settings', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await row(page, 'Stretch').click();
    await page.getByRole('link', { name: 'Change game settings' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  });
});

test.describe('Level up, judged once', () => {
  const NINE = Array.from({ length: 9 }, (_, i) => `2026-11-${20 + i}`);

  test('a second tab with a stale total does not show the same level again', async ({
    page,
    context,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    const other = await context.newPage();
    await other.clock.setFixedTime(FIXED_NOW);
    await other.goto('/');
    await expect(level(other).locator('.level-xp')).toHaveText('90 / 100 XP');
    await row(page, 'Stretch').click();
    await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toBeVisible();
    // The other tab still shows 90 and ticks the same box: it crosses on its own numbers, but the
    // device has shown Level 2 already.
    await row(other, 'Stretch').click();
    await expect(toast(other)).toContainText('Stretch done');
    await expect(other.getByRole('dialog')).toHaveCount(0);
    await other.close();
  });

  test('Welcome back waits for a sync to have gone through, then shows', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), ['2026-11-20'], true);
    // The page greets the injected gap once; only then is the device made to look unsynced, so
    // that greeting can't write its mark after the delete.
    const heading = page.getByRole('heading', { level: 1, name: 'Welcome back.' });
    await expect(heading).toBeVisible();
    await expect.poll(async () => (await metaOf(page, 'welcome_seen')) !== undefined).toBe(true);
    await forgetMeta(page, ['last_synced', 'welcome_seen']);
    // The network fails: the log may be stale, so nothing is judged.
    let refused = 0;
    await page.route('**/rest/v1/**', (route) => {
      if (route.request().url().includes('/rpc/pull_changes')) refused += 1;
      return route.abort();
    });
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect.poll(() => refused).toBeGreaterThan(0);
    await expect(heading).toHaveCount(0);
    // The network is back: the first pull that goes through settles it.
    await page.unroute('**/rest/v1/**');
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    await expect(heading).toBeVisible();
  });
});

test.describe('Settings › Game', () => {
  test('Game is Off, Subtle or Full with a line that follows the choice, then the two switches @laptop', async ({
    page,
    isMobile,
  }) => {
    await spyVibrate(page);
    await page.goto('/settings');
    await expect(page.getByText('Game', { exact: true })).toBeVisible();
    await expectGame(page, 'Subtle');
    const cel = page.getByRole('switch', { name: 'Celebrations' });
    const hap = page.getByRole('switch', { name: 'Haptics' });
    for (const s of [cel, hap]) await expect(s).toHaveAttribute('aria-checked', 'true');
    for (const [level, line] of [
      ['Off', 'No XP or levels. Ticks, goals and results stay.'],
      ['Subtle', 'A level line on Today and XP in the toast.'],
      ['Full', 'Adds the level card, the week’s quest on Today and XP on each row.'],
    ] as const) {
      await setGame(page, level);
      await expectGame(page, level);
      await expect(page.getByText(line, { exact: true })).toBeVisible();
    }
    await expect(
      page.getByText(
        `Tick and level-up animations. Off automatically when your ${isMobile ? 'phone' : 'device'} asks for reduced motion.`,
      ),
    ).toBeVisible();
    await expect(page.getByText('A short buzz on each tick.')).toBeVisible();
    for (const s of [cel, hap]) {
      const b = (await s.boundingBox())!;
      expect(b.width).toBe(52);
      expect(b.height).toBe(32);
    }
    await expectNoAxeViolations(page);
  });

  test('the Haptics row is left out on a device that cannot vibrate', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'vibrate', {
        value: undefined,
        configurable: true,
      });
      delete (Navigator.prototype as unknown as Record<string, unknown>).vibrate;
    });
    await page.goto('/settings');
    await expect(gameGroup(page)).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Haptics' })).toHaveCount(0);
  });

  test('switching the game off records the change, hides XP, keeps Celebrations and Haptics, and on again shows XP earned all along', async ({
    page,
  }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await row(page, 'Stretch').click();
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    // The tick is on screen at once; leave only when it is stored.
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expectGame(page, 'Off');
    await expect(page.getByText('The tick animation. Off automatically when your')).toBeVisible();
    await expect(page.getByRole('switch', { name: 'Celebrations' })).toBeEnabled();
    await expect(page.getByRole('switch', { name: 'Haptics' })).toBeEnabled();
    await expect
      .poll(async () =>
        (await readTable<{ intensity: string }>(page, 'game_switch_event')).map((e) => e.intensity),
      )
      .toEqual(['off']);
    const [settings] = await readTable<{ game_intensity: string; id: string }>(
      page,
      'user_settings',
    );
    expect(settings).toMatchObject({ game_intensity: 'off', id: USER.id });
    const before = await pulledToken(page);
    await page.goto('/');
    await expect(level(page)).toHaveCount(0);
    await expect(row(page, 'Stretch')).toHaveAttribute('aria-pressed', 'true');
    await seeded(page);
    // This load's pull has finished (the token is new): XP is settled and a tick is judged.
    await expect.poll(() => pulledToken(page)).not.toBe(before);
    await row(page, 'Stretch').click();
    await expect(row(page, 'Stretch')).toHaveAttribute('aria-pressed', 'false');
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(toast(page).locator('.toast-xp')).toHaveCount(0);
    // The tick buzz is the habit's, not the game's.
    expect((await buzzes(page)).length).toBeGreaterThan(0);
    await page.goto('/settings');
    await setGame(page, 'Subtle');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(2);
    await page.goto('/');
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    expect(await readTable(page, 'game_switch_event')).toHaveLength(2);
  });

  test('Haptics off stops the buzz and Celebrations off makes the animations instant', async ({
    page,
  }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    expect(await buzzes(page)).toEqual([10]);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Haptics' }).click();
    await page.getByRole('switch', { name: 'Celebrations' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-calm', '');
    expect(
      await page.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue('--gh-tick'),
      ),
    ).toMatch(/^0m?s$/);
    await expect
      .poll(
        async () =>
          (await readTable<{ haptics: boolean; celebrations: boolean }>(page, 'user_settings'))[0],
      )
      .toMatchObject({ haptics: false, celebrations: false });
    await page.goto('/');
    // Off, then on again: a tick with Haptics off.
    await row(page, 'Stretch').click();
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    // The spy restarts with the page: nothing buzzed since the reload.
    expect(await buzzes(page)).toEqual([]);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Celebrations' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-calm', '');
  });

  test('a switch tapped before the store has opened waits for it and is saved @laptop', async ({
    page,
  }) => {
    // The first answer of the database's open is held back, as on a slow device.
    await page.addInitScript(() => {
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (this: IDBFactory, ...a: [string, number?]) {
        const req = open.apply(this, a as [string, number]);
        if (String(a[0]).startsWith('grithouse-'))
          req.addEventListener(
            'success',
            (e) => {
              e.stopImmediatePropagation();
              setTimeout(() => req.dispatchEvent(new Event('success')), 1500);
            },
            { capture: true, once: true },
          );
        return req;
      };
    });
    await page.goto('/settings');
    const haptics = page.getByRole('switch', { name: 'Haptics' });
    await haptics.click();
    await expect(haptics).toHaveAttribute('aria-checked', 'false');
    await expect
      .poll(async () =>
        (await readTable<{ haptics?: boolean }>(page, 'user_settings')).map((r) => r.haptics),
      )
      .toEqual([false]);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('switch', { name: 'Haptics' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('a switch that cannot be saved goes back and says so in a toast @laptop', async ({
    page,
  }) => {
    await failStore(page, 'user_settings');
    await page.goto('/settings');
    // The store is open once the Recently deleted row has its value.
    await expect(page.locator('.row-right').filter({ hasText: 'None' })).toBeVisible();
    await failWith(page, 'QuotaExceededError');
    await page.getByRole('switch', { name: 'Haptics' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Haptics is still on');
    await expect(alert).toContainText(
      'This device is out of storage. Free up some space, then try again.',
    );
    await expect(page.getByRole('switch', { name: 'Haptics' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect(alert.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    // No line under the row.
    await expect(page.locator('.switch-row').getByRole('alert')).toHaveCount(0);
    await expectNoAxeViolations(page);
    // It stays until the next tap, which fails another way and replaces it.
    await failWith(page, 'AbortError');
    await setGame(page, 'Off');
    await expect(alert).toContainText('Game is still Subtle');
    await expect(alert).toContainText(
      'That change wasn’t saved on this device. Pick it again to try again.',
    );
    await expectGame(page, 'Subtle');
    expect(await readTable(page, 'user_settings')).toHaveLength(0);
    // A save that works takes it away.
    await failWith(page, null);
    await page.getByRole('switch', { name: 'Celebrations' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('switch', { name: 'Celebrations' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  test('the Game rows are a 15/600 label over a 13/400 muted description', async ({ page }) => {
    await page.goto('/settings');
    const row0 = page.locator('.switch-text').first();
    const style = (sel: string) =>
      row0.locator(sel).evaluate((el) => {
        const c = getComputedStyle(el);
        return [c.fontSize, c.fontWeight, c.color];
      });
    const [size, weight] = await style('.row-title');
    expect([size, weight]).toEqual(['15px', '600']);
    const [subSize, subWeight, subColor] = await style('.row-sub');
    expect([subSize, subWeight]).toEqual(['13px', '400']);
    const ink = await row0.locator('.row-title').evaluate((el) => getComputedStyle(el).color);
    expect(subColor).not.toBe(ink);
  });

  test('every Settings row fits at 320 px and 200% text, the value under the title', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 2600 });
    await page.goto('/settings');
    await expect(gameGroup(page)).toBeVisible();
    // A value sits at the right of a roomy row.
    await expect(page.locator('.list-row .row-right').first()).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(300);
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
    // Below 15.5em the value joins the subline after " · ".
    for (const r of await page.locator('.list-row .row-right').all()) await expect(r).toBeHidden();
    const sync = page.getByTestId('settings-sync');
    await expect(sync.locator('.row-inline')).toBeVisible();
    await expect(sync.locator('.row-sub')).toContainText(' · ');
    const deleted = page.getByRole('link', { name: /Recently deleted/ });
    await expect(deleted.locator('.row-sub')).toContainText('Kept for 30 days · None');
    const title = (await deleted.locator('.row-title').boundingBox())!;
    const icon = (await deleted.locator('svg').first().boundingBox())!;
    expect(Math.abs(icon.y - title.y)).toBeLessThan(8);
    await expectNoAxeViolations(page);
  });
});

test.describe('Mood', () => {
  test('a pick saves, opens the Energy sheet, and a tap on energy saves at once @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await expect(mood(page).getByRole('button', { name: /Good/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const sheet = page.getByRole('dialog', { name: 'Mood saved' });
    await expect(sheet).toBeVisible();
    await expect(sheet.locator('.mood-value')).toHaveText('4');
    await expect(sheet.locator('.mood-saved-word')).toBeVisible();
    await expect(sheet.getByText('Sunday 6 Dec')).toBeVisible();
    await expect(
      sheet.getByText('Mood stays in your account. It is never sent to analytics.'),
    ).toBeVisible();
    const energy = sheet.getByRole('group', { name: 'Energy (optional)' });
    await expect(energy.getByRole('button')).toHaveText([
      'Drained',
      'Low',
      'Steady',
      'Good',
      'High',
    ]);
    if (!isMobile) expect((await sheet.boundingBox())!.width).toBe(400);
    await expectNoAxeViolations(page);
    await energy.getByRole('button', { name: 'Steady' }).click();
    await expect(energy.getByRole('button', { name: 'Steady' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect
      .poll(async () => (await readTable<{ energy: number }>(page, 'mood_checkin')).at(-1)?.energy)
      .toBe(3);
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toHaveCount(0);
    await expect(mood(page).getByRole('button', { name: /Good/ })).toBeFocused();
    await expect(energyButton(page)).toHaveText('Energy · Steady');
    await expect(energyButton(page)).toHaveAccessibleName('Energy, Steady. Change');
    const events = await readTable<{ mood: number; energy: number | null; local_date: string }>(
      page,
      'mood_checkin',
    );
    expect(events.map((e) => [e.mood, e.energy, e.local_date])).toEqual([
      [4, null, '2026-12-06'],
      [4, 3, '2026-12-06'],
    ]);
  });

  test('the energy button opens the same sheet titled Energy, and a tap on the chosen one clears it', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Okay/ }).click();
    await page
      .getByRole('dialog', { name: 'Mood saved' })
      .getByRole('button', { name: 'Done' })
      .click();
    await expect(energyButton(page)).toHaveText('Add energy');
    await energyButton(page).click();
    const sheet = page.getByRole('dialog', { name: 'Energy' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('button', { name: 'High' }).click();
    await expect(energyButton(page)).toHaveText('Energy · High');
    await sheet.getByRole('button', { name: 'High' }).click();
    await expect(sheet.getByRole('button', { name: 'High' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(energyButton(page)).toHaveText('Add energy');
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(energyButton(page)).toBeFocused();
  });

  test('another mood replaces it and keeps energy, with a live message and no sheet or toast', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Steady' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      toast(page).filter({ hasText: /\w/ }).filter({ hasNotText: 'Mood changed' }),
    ).toHaveCount(0);
    await expect(page.locator('.mood [role=status]')).toHaveText('Mood changed to Great');
    await expect(energyButton(page)).toHaveText('Energy · Steady');
    expect(
      (await readTable<{ mood: number; energy: number }>(page, 'mood_checkin')).at(-1),
    ).toMatchObject({
      mood: 5,
      energy: 3,
    });
  });

  test('tapping the chosen mood clears it with no toast, and setting it again brings the energy back', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Drained' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await expect(mood(page).getByRole('button', { name: /Low/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(energyButton(page)).toHaveCount(0);
    await expect(page.locator('.mood [role=status]')).toHaveText('Mood cleared');
    await expect(toast(page).locator('.toast')).toHaveCount(0);
    await mood(page).getByRole('button', { name: /Okay/ }).click();
    // The day already has energy: no sheet, and it is back.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(energyButton(page)).toHaveText('Energy · Drained');
    await expect
      .poll(async () =>
        (await readTable<{ mood: number }>(page, 'mood_checkin')).some((m) => m.mood === 3),
      )
      .toBe(true);
    await page.reload();
    await expect(mood(page).getByRole('button', { name: /Okay/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('+5 XP once for the day however the mood changes', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+10 XP');
    await expect(level(page).locator('.level-xp')).toHaveText('10 / 100 XP');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
  });

  test('a mood that is not saved puts the scale back and says so', async ({ page }) => {
    await failStore(page, 'mood_checkin');
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await failWith(page, 'QuotaExceededError');
    await mood(page).getByRole('button', { name: /Low/ }).click();
    const alert = page.getByRole('alert').filter({ hasText: 'Your mood' });
    await expect(alert).toContainText('Your mood wasn’t saved');
    await expect(alert).toContainText(FULL_MOOD);
    await expect(alert.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await expect(mood(page).getByRole('button', { name: /Low/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(level(page).locator('.level-xp')).toHaveText('0 / 100 XP');
    await expectNoAxeViolations(page);
    // Tapping it again is the retry.
    await failWith(page, 'AbortError');
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await expect(alert).toContainText(OTHER_MOOD);
    await failWith(page, null);
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Mood saved' })).toBeVisible();
  });

  test('a clear that is not saved says what stuck, and energy that is not saved shows a banner above the control', async ({
    page,
  }) => {
    await failStore(page, 'mood_checkin');
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Mood saved' });
    await expect(sheet).toBeVisible();
    await failWith(page, 'QuotaExceededError');
    await sheet.getByRole('button', { name: 'Steady' }).click();
    const banner = sheet.getByRole('alert');
    await expect(banner).toHaveText(
      'Energy wasn’t saved: this device is out of storage. Free up some space, then pick it again.',
    );
    await expect(sheet.getByRole('button', { name: 'Steady' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const b = (await banner.boundingBox())!;
    const g = (await sheet.getByRole('group', { name: 'Energy (optional)' }).boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(g.y);
    await failWith(page, 'AbortError');
    await sheet.getByRole('button', { name: 'Low', exact: true }).click();
    await expect(banner).toHaveText(
      'Energy wasn’t saved on this device. Pick it again to try again.',
    );
    await failWith(page, null);
    await sheet.getByRole('button', { name: 'Low', exact: true }).click();
    await expect(banner).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Done' }).click();
    await failWith(page, 'AbortError');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await expect(page.getByRole('alert')).toContainText('Your mood is still Good');
    await expect(mood(page).getByRole('button', { name: /Good/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('the scale stacks below 14.5em and stays a row above it', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const boxes = async () => {
      const out = [];
      for (const b of await mood(page).getByRole('button').all())
        out.push((await b.boundingBox())!);
      return out;
    };
    // 320 px at 100%: a row of five.
    let b = await boxes();
    expect(new Set(b.map((x) => x.y)).size).toBe(1);
    expect(await splitWords(page)).toEqual([]);
    // 320 px at 200% (8.75em) and 360 px at 150% (13.3em): one per row, in order.
    for (const [w, pct] of [
      [320, 200],
      [360, 150],
    ] as const) {
      await page.setViewportSize({ width: w, height: 700 });
      await page.addStyleTag({ content: `html { font-size: ${pct}%; }` });
      await page.waitForTimeout(300);
      b = await boxes();
      expect(new Set(b.map((x) => x.x)).size).toBe(1);
      expect(b.map((x) => x.y)).toEqual([...b.map((x) => x.y)].sort((p, q) => p - q));
      expect(new Set(b.map((x) => x.y)).size).toBe(5);
      for (const x of b) expect(x.height).toBeGreaterThanOrEqual(56);
      await expect(mood(page).getByRole('button')).toHaveText([
        '1Rough',
        '2Low',
        '3Okay',
        '4Good',
        '5Great',
      ]);
      expect(await splitWords(page)).toEqual([]);
      await expectNoHorizontalOverflow(page);
    }
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mood saved' })).toBeVisible();
  });

  test('a level reached on a mood waits for the sheet to close', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(
      page,
      await habitId(page, 'Stretch'),
      Array.from({ length: 9 }, (_, i) => `2026-11-${20 + i}`),
    );
    await injectRows(page, 'mood_checkin', [{ local_date: '2026-11-21', mood: 3, energy: null }]);
    await expect(level(page).locator('.level-xp')).toHaveText('95 / 100 XP');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mood saved' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toHaveCount(0);
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('dialog', { name: 'Level 2 reached' })).toContainText(
      '100 XP. It came from 9 ticks and 2 mood check-ins over 17 days.',
    );
  });

  test('mood and level are not shown on a past day', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch', 'Daily');
    await page
      .getByRole('group', { name: 'This week' })
      .getByRole('button', { name: /^Fri 4 December/ })
      .click();
    await expect(mood(page)).toHaveCount(0);
    await expect(level(page)).toHaveCount(0);
  });

  test('the Energy sheet stacks its five buttons at large text, with no split word', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await expect(page.getByRole('dialog', { name: 'Mood saved' })).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(300);
    const ys = await page
      .getByRole('group', { name: 'Energy (optional)' })
      .getByRole('button')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(ys).size).toBe(5);
    expect(await splitWords(page, '.sheet')).toEqual([]);
  });
});

test.describe('Welcome back', () => {
  async function pastCheckin(page: Page, name: string, date: string) {
    await page.goto('/');
    await addHabit(page, name);
    await injectTicks(page, await habitId(page, name), [date], true);
  }

  test('shows once after a gap of 7 days, with Still here, and not again @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await addGoal(page, 'Get fit', '48', true);
    await page.goto('/');
    await injectTicks(page, await habitId(page, 'Stretch'), ['2026-11-24'], true);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    await expect(page).toHaveTitle('Welcome back · GritHouse');
    await expect(
      page.getByText('12 days since your last check-in').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Nothing was reset. Everything you’ve logged is where you left it. This week starts fresh.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Still here')).toBeVisible();
    await expect(page.getByText('Get fit')).toBeVisible();
    await expect(page.getByText('0/48')).toBeVisible();
    await expect(page.getByText('Level', { exact: true })).toBeVisible();
    await expect(page.getByText('1 · 10 XP')).toBeVisible();
    await expect(page.getByText('You can log any of the last 7 days.')).toBeVisible();
    if (isMobile)
      await expect(page.locator('.bottom-nav').filter({ visible: true })).toHaveCount(0);
    else {
      await expect(
        page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }),
      ).toHaveCount(1);
      expect(
        await page
          .locator('.display.huge')
          .filter({ visible: true })
          .evaluate((el) => getComputedStyle(el).fontSize),
      ).toBe('72px');
    }
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Pick one habit for today' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('Welcome back.')).toHaveCount(0);
  });

  test('never shows with no check-in at all, or after a gap shorter than 7 days', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await injectTicks(page, await habitId(page, 'Stretch'), ['2026-11-30'], true);
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('Welcome back.')).toHaveCount(0);
  });

  test('Log days I missed opens yesterday in past-day mode', async ({ page }) => {
    await pastCheckin(page, 'Stretch', '2026-11-20');
    await page.getByRole('button', { name: 'Log days I missed' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Saturday' })).toBeVisible();
    await expect(page.getByText('Logging for Saturday 5 Dec')).toBeVisible();
  });

  test('game off leaves out the Level row, and with no goals the section too', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/');
    await injectTicks(page, await habitId(page, 'Stretch'), ['2026-11-20'], true);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    await expect(page.getByText('Still here')).toHaveCount(0);
    await expect(page.getByText('Level', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pick one habit for today' })).toBeVisible();
  });

  test('lists three goals, the most recently ticked first, then how many more', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    for (const g of ['One', 'Two', 'Three', 'Four', 'Five']) {
      await addGoal(page, g, '10');
    }
    await page.goto('/');
    await injectTicks(page, await habitId(page, 'Stretch'), ['2026-11-20'], true);
    await expect(page.getByText('2 more goals')).toBeVisible();
    // Newest first when none was ticked: Five, Four, Three.
    await expect(page.locator('.still-row').filter({ hasText: /^(Five|Four|Three)/ })).toHaveCount(
      3,
    );
    await expect(page.locator('.still-row').filter({ hasText: /^(One|Two)/ })).toHaveCount(0);
  });

  test('the title is capped at 17vw and the buttons reflow at 200 px @laptop', async ({ page }) => {
    await pastCheckin(page, 'Stretch', '2026-11-20');
    const h1 = page.getByRole('heading', { level: 1, name: 'Welcome back.' });
    await expect(h1).toBeVisible();
    const w = page.viewportSize()!.width;
    const size = await h1.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(size).toBeLessThanOrEqual(w * 0.17 + 0.5);
  });

  /**
   * The first pull of the next page load answers with `rows` (then nothing), as a server holding
   * other devices' history would. A page that is about to unload gets none, so it can't eat them.
   */
  async function pullAnswers(page: Page, rows: { t: string; r: Record<string, unknown> }[]) {
    let armed = false;
    let served = false;
    page.once('framenavigated', () => (armed = true));
    await page.route('**/rest/v1/rpc/pull_changes', (route) => {
      const list =
        served || !armed
          ? []
          : rows.map((x, i) => ({ ...x, ts: `2026-12-06T10:00:00.00000${i}Z` }));
      if (armed) served = true;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ now: '2026-12-06T10:00:01.000000Z', rows: list }),
      });
    });
  }
  const serverCheckin = (habit_id: string, local_date: string, n: number) => ({
    t: 'checkin',
    r: {
      id: `0190cccc-0000-7000-8000-${String(n).padStart(12, '0')}`,
      user_id: USER.id,
      created_hlc: `${(FIXED_NOW.getTime() - 3_600_000 + n).toString(16).padStart(12, '0')}-0000-srv`,
      updated_hlc: `${(FIXED_NOW.getTime() - 3_600_000 + n).toString(16).padStart(12, '0')}-0000-srv`,
      device_id: 'srv',
      deleted_at: null,
      habit_id,
      local_date,
      value: 1,
      action: 'add',
    },
  });

  test('a device that synced before, with a stale local log, shows nothing once the pull brings newer days', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const id = await habitId(page, 'Stretch');
    await injectTicks(page, id, ['2026-11-26']);
    await forgetMeta(page, ['welcome_seen']);
    await pullAnswers(page, [serverCheckin(id, '2026-12-05', 1)]);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect
      .poll(async () =>
        (await readTable<{ key: string }>(page, 'meta')).some((m) => m.key === 'last_pulled'),
      )
      .toBe(true);
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(2);
    await page.waitForTimeout(500);
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toHaveCount(0);
    expect(
      (await readTable<{ key: string }>(page, 'meta')).some((m) => m.key === 'welcome_seen'),
    ).toBe(false);
  });

  async function freshDevice(
    browser: Browser,
    page: Page,
    last: string,
  ): Promise<{ fresh: Page; context: BrowserContext }> {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const habit = (await readTable(page, 'habit'))[0]!;
    const schedule = (await readTable(page, 'habit_schedule'))[0]!;
    const context = await browser.newContext({ timezoneId: 'Africa/Accra' });
    const fresh = await context.newPage();
    await fresh.clock.setFixedTime(FIXED_NOW);
    await seedSession(fresh);
    await pullAnswers(fresh, [
      { t: 'habit', r: habit },
      { t: 'habit_schedule', r: schedule },
      serverCheckin(String(habit.id), last, 2),
    ]);
    await fresh.goto('/');
    return { fresh, context };
  }

  test('a fresh device whose pulled history is 10 days old shows it once', async ({
    page,
    browser,
  }) => {
    const { fresh, context } = await freshDevice(browser, page, '2026-11-26');
    await expect(fresh.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    await expect(
      fresh.getByText('10 days since your last check-in').filter({ visible: true }),
    ).toBeVisible();
    await fresh.reload();
    await expect(fresh.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await fresh.waitForTimeout(500);
    await expect(fresh.getByRole('heading', { level: 1, name: 'Welcome back.' })).toHaveCount(0);
    await context.close();
  });

  test('a fresh device whose pulled history is recent shows nothing', async ({ page, browser }) => {
    const { fresh, context } = await freshDevice(browser, page, '2026-12-05');
    await expect(fresh.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect.poll(async () => (await readTable(fresh, 'checkin')).length).toBe(1);
    await fresh.waitForTimeout(500);
    await expect(fresh.getByRole('heading', { level: 1, name: 'Welcome back.' })).toHaveCount(0);
    await context.close();
  });

  /**
   * A device (one browser context) with `count` tabs whose first pull answers with a habit and
   * a check-in on `last`, once across all of them, as a server holding another device's history.
   */
  async function freshTabs(browser: Browser, page: Page, last: string, count: number) {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const habit = (await readTable(page, 'habit'))[0]!;
    const schedule = (await readTable(page, 'habit_schedule'))[0]!;
    const rows = [
      { t: 'habit', r: habit },
      { t: 'habit_schedule', r: schedule },
      serverCheckin(String(habit.id), last, 2),
    ];
    const context = await browser.newContext({ timezoneId: 'Africa/Accra' });
    let served = false;
    const pages: Page[] = [];
    for (let i = 0; i < count; i++) {
      const tab = await context.newPage();
      await tab.clock.setFixedTime(FIXED_NOW);
      await seedSession(tab);
      await tab.route('**/rest/v1/rpc/pull_changes', (route) => {
        const list = served
          ? []
          : rows.map((x, j) => ({ ...x, ts: `2026-12-06T10:00:00.00000${j}Z` }));
        served = true;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ now: '2026-12-06T10:00:01.000000Z', rows: list }),
        });
      });
      pages.push(tab);
    }
    return { context, pages };
  }
  const welcomeHeading = (p: Page) => p.getByRole('heading', { level: 1, name: 'Welcome back.' });
  const welcomeShown = async (pages: Page[]) =>
    (await Promise.all(pages.map((p) => welcomeHeading(p).count()))).reduce((a, b) => a + b, 0);

  test('two tabs opened together on a fresh device: one greets the gap, once', async ({
    page,
    browser,
  }) => {
    const { context, pages } = await freshTabs(browser, page, '2026-11-26', 2);
    await Promise.all(pages.map((p) => p.goto('/')));
    await expect.poll(() => welcomeShown(pages), { timeout: 15_000 }).toBeGreaterThan(0);
    await pages[0]!.waitForTimeout(1500);
    expect(await welcomeShown(pages)).toBe(1);
    await context.close();
  });

  test('a second tab opened on Today beside a tab on Settings shows it within seconds, once in total', async ({
    page,
    browser,
  }) => {
    const { context, pages } = await freshTabs(browser, page, '2026-11-26', 2);
    const [first, second] = pages as [Page, Page];
    await first.goto('/settings');
    await expect(first.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
    await expect.poll(() => pulledToken(first)).toBeDefined();
    await second.goto('/');
    await expect(welcomeHeading(second)).toBeVisible({ timeout: 8_000 });
    await first.bringToFront();
    await first.getByRole('link', { name: 'Today' }).filter({ visible: true }).first().click();
    await expect(first.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await first.waitForTimeout(1500);
    expect(await welcomeShown(pages)).toBe(1);
    await first.reload();
    await expect(first.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await first.waitForTimeout(1000);
    expect(await welcomeShown(pages)).toBe(1);
    await context.close();
  });

  test('two tabs reloaded together after the mark was forgotten: one greets the gap', async ({
    page,
    browser,
  }) => {
    const { context, pages } = await freshTabs(browser, page, '2026-11-26', 2);
    const [first, second] = pages as [Page, Page];
    await first.goto('/');
    await expect(welcomeHeading(first)).toBeVisible();
    await second.goto('/');
    await expect(second.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await forgetMeta(first, ['welcome_seen']);
    await Promise.all([first.reload(), second.reload()]);
    await expect.poll(() => welcomeShown(pages), { timeout: 15_000 }).toBeGreaterThan(0);
    await first.waitForTimeout(1500);
    expect(await welcomeShown(pages)).toBe(1);
    await context.close();
  });

  test('on a laptop both columns start 32px under the title rule, icons centred on a one-line label', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await pastCheckin(page, 'Stretch', '2026-11-20');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    const rule = await page
      .locator('.title-row.span')
      .evaluate(
        (e) => e.getBoundingClientRect().bottom + parseFloat(getComputedStyle(e).marginBottom),
      );
    const body = (await page.locator('.welcome .body').boundingBox())!;
    const still = (await page.locator('.still .section-head').boundingBox())!;
    expect(Math.abs(body.y - still.y)).toBeLessThan(2);
    expect(body.y - rule).toBeGreaterThanOrEqual(19);
    const btn = page.locator('.welcome-actions .btn-primary');
    const b = (await btn.boundingBox())!;
    const icon = (await btn.locator('svg').boundingBox())!;
    expect(Math.abs(icon.y + icon.height / 2 - (b.y + b.height / 2))).toBeLessThan(1);
    const other = page.locator('.welcome-actions .btn-secondary');
    const o = (await other.boundingBox())!;
    const oi = (await other.locator('svg').boundingBox())!;
    expect(Math.abs(oi.y + oi.height / 2 - (o.y + o.height / 2))).toBeLessThan(1);
    expect(o.height).toBe(b.height);
    expect(o.y).toBe(b.y);
  });

  test('on a phone the actions sit at the bottom of a short screen', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await pastCheckin(page, 'Stretch', '2026-11-20');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    const tip = (await page.locator('.welcome-tip').boundingBox())!;
    expect(tip.y + tip.height).toBeGreaterThan(900 - 80);
  });

  test('buttons and values reflow at 200 px wide', async ({ page }) => {
    await page.setViewportSize({ width: 200, height: 900 });
    await pastCheckin(page, 'Stretch', '2026-11-20');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  test('fits at 320 px and 200% text with no split word', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await pastCheckin(page, 'Stretch', '2026-11-20');
    await expect(page.getByRole('heading', { level: 1, name: 'Welcome back.' })).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(300);
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});
