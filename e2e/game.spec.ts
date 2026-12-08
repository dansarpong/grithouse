import { expect, test, type Locator, type Page } from '@playwright/test';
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
async function addGoal(page: Page, name: string, target: string, link = false) {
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
}

/** Rows written straight into IndexedDB (older than the strip can log), then a reload. */
async function injectRows(
  page: Page,
  table: string,
  rows: Record<string, unknown>[],
  welcomeSeen: string | null = null,
) {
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

test.describe('XP and the level line', () => {
  test('Today shows the level line and the mood scale above the habits @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await expect(level(page)).toHaveCount(1);
    await expect(level(page)).toHaveAccessibleName('Level 1, 0 of 100 XP');
    await expect(level(page).locator('.level-name')).toHaveText('Level 1');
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

  test('a tick on a linked habit earns 15, and unlinking afterwards takes nothing away', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await addGoal(page, 'Get fit', '48', true);
    await page.goto('/');
    await row(page, 'Stretch').click();
    await expect(toast(page).locator('.toast-xp')).toHaveText('+15 XP');
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
    await patchRows(page, 'habit_goal_link', { unlinked_on: '2026-12-07' });
    await page.reload();
    await expect(level(page).locator('.level-xp')).toHaveText('15 / 100 XP');
  });

  test('hitting the weekly target adds 50 once, and undoing it keeps them', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    const id = await habitId(page, 'Stretch');
    await patchRows(page, 'habit_schedule', { effective_from: '2026-11-01' });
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
    await expect(level(page).locator('.level-name')).toHaveText('Level 2');
    await expect(level(page).locator('.level-xp')).toHaveText('100 / 260 XP');
    await injectTicks(page, id, days(26));
    await expect(level(page).locator('.level-name')).toHaveText('Level 3');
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
    await expect(dialog.getByRole('button', { name: 'Back to today' })).toBeFocused();
    expect(await buzzes(page)).toEqual([10, [30, 60, 30]]);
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
  });

  test('Back to today closes it and returns to the tick', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await row(page, 'Stretch').click();
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(row(page, 'Stretch')).toBeFocused();
    await expect(level(page).locator('.level-name')).toHaveText('Level 2');
    // The level is reached once: another tick or an undo doesn't open it again.
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await row(page, 'Stretch').click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('never opens with the game off, and the buzz follows Haptics only', async ({ page }) => {
    await spyVibrate(page);
    await page.goto('/');
    await addHabit(page, 'Stretch');
    await injectTicks(page, await habitId(page, 'Stretch'), NINE);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Game layer' }).click();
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

test.describe('Settings › Game', () => {
  test('lists the three switches with their descriptions @laptop', async ({ page, isMobile }) => {
    await spyVibrate(page);
    await page.goto('/settings');
    await expect(page.getByText('Game', { exact: true })).toBeVisible();
    const game = page.getByRole('switch', { name: 'Game layer' });
    const cel = page.getByRole('switch', { name: 'Celebrations' });
    const hap = page.getByRole('switch', { name: 'Haptics' });
    for (const s of [game, cel, hap]) await expect(s).toHaveAttribute('aria-checked', 'true');
    await expect(
      page.getByText('XP and levels as feedback on progress. Goal progress shows either way.'),
    ).toBeVisible();
    await expect(
      page.getByText(
        `Tick and level-up animations. Off automatically when your ${isMobile ? 'phone' : 'device'} asks for reduced motion.`,
      ),
    ).toBeVisible();
    await expect(page.getByText('A short buzz on each tick.')).toBeVisible();
    for (const s of [game, cel, hap]) {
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
    await expect(page.getByRole('switch', { name: 'Game layer' })).toBeVisible();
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
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Game layer' }).click();
    await expect(page.getByRole('switch', { name: 'Game layer' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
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
    await page.goto('/');
    await expect(level(page)).toHaveCount(0);
    await row(page, 'Stretch').click();
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(toast(page).locator('.toast-xp')).toHaveCount(0);
    // The tick buzz is the habit's, not the game's.
    expect((await buzzes(page)).length).toBeGreaterThan(0);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Game layer' }).click();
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
    await row(page, 'Stretch').click();
    await row(page, 'Stretch').click();
    // The spy restarts with the page: nothing buzzed since the reload.
    expect(await buzzes(page)).toEqual([]);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Celebrations' }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-calm', '');
  });

  test('a switch that cannot be saved goes back and says so in a toast @laptop', async ({
    page,
  }) => {
    await failStore(page, 'user_settings');
    await page.goto('/settings');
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
    await page.getByRole('switch', { name: 'Game layer' }).click();
    await expect(alert).toContainText('Game layer is still on');
    await expect(alert).toContainText(
      'That change wasn’t saved on this device. Tap the switch to try again.',
    );
    await expect(page.getByRole('switch', { name: 'Game layer' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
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

  test('Settings fits at 320 px and 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/settings');
    await expect(page.getByRole('switch', { name: 'Game layer' })).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(300);
    // The Game rows are this milestone's; the rows below them wait on request #77.
    for (const id of ['game', 'celebrations', 'haptics'])
      expect(await splitWords(page, `.switch-text:has(#sw-${id}-l)`)).toEqual([]);
    await expectNoHorizontalOverflow(page);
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
    await expect(level(page).locator('.level-xp')).toHaveText('0 / 100 XP');
    await mood(page).getByRole('button', { name: /Good/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('5 / 100 XP');
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await mood(page).getByRole('button', { name: /Great/ }).click();
    await mood(page).getByRole('button', { name: /Low/ }).click();
    await expect(level(page).locator('.level-xp')).toHaveText('5 / 100 XP');
    await expect(toast(page).locator('.toast-xp')).toHaveCount(0);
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
    await expect(page.getByText('12 days since your last check-in')).toBeVisible();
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
        await page.locator('.display.huge').evaluate((el) => getComputedStyle(el).fontSize),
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
    await page.getByRole('switch', { name: 'Game layer' }).click();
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
