import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
  USER,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

// Sunday 6 December 2026: the week that ended is 23 – 29 November.
const SUNDAY = FIXED_NOW;
const SATURDAY = new Date('2026-12-05T10:00:00Z');

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(SUNDAY);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const reviews = async (page: Page) =>
  (await readTable<{ kind: string; ref_id: string }>(page, 'activity_event')).filter(
    (e) => e.kind === 'results_viewed',
  );

/** Rows written straight into IndexedDB (past the strip's 7 days), then a reload. */
async function inject(page: Page, table: string, rows: Record<string, unknown>[]) {
  await page.evaluate(
    ({ name, table, rows, user }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction([table, 'meta'], 'readwrite');
          tx.objectStore('meta').put({ key: 'welcome_seen', value: '2099-01-01' });
          rows.forEach((r, i) => {
            const stamp = `${(1_700_000_000_000 + i).toString(16).padStart(12, '0')}-0000-e2e`;
            tx.objectStore(table).put({
              id: `0190cccc-0000-7000-8000-${table.length}${String(i).padStart(7, '0')}${String(Math.round(Math.random() * 1e4)).padStart(4, '0')}`,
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
    { name: `grithouse-${USER.id}`, table, rows, user: USER.id },
  );
}

const idOf = async (page: Page, name: string) =>
  (await readTable<{ id: string; name: string }>(page, 'habit')).find((h) => h.name === name)!.id;

/**
 * Habits made on 16 November (a linked Stretch, 3 a week, towards Get fit; an unlinked Read), then
 * ticks and moods written into the weeks that followed. Leaves the clock on `now`.
 */
async function seedWeeks(page: Page, now: Date, earlier = false) {
  await page.clock.setFixedTime(new Date('2026-11-16T10:00:00Z'));
  await page.goto('/habits/new');
  for (const name of ['Stretch', 'Read']) {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Times a week', exact: true }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
  }
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill('Get fit');
  await page.getByLabel('Target').fill('48');
  await page.getByRole('checkbox', { name: /Stretch/ }).check();
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByRole('heading', { name: 'Get fit' }).first()).toBeVisible();
  await expect.poll(async () => (await readTable(page, 'habit_goal_link')).length).toBe(1);
  const stretch = await idOf(page, 'Stretch');
  const read = await idOf(page, 'Read');
  const tick = (habit_id: string, local_date: string) => ({
    habit_id,
    local_date,
    value: 1,
    action: 'add',
  });
  await inject(page, 'checkin', [
    ...(earlier ? [tick(stretch, '2026-11-17')] : []),
    tick(stretch, '2026-11-23'),
    tick(stretch, '2026-11-25'),
    tick(stretch, '2026-11-27'),
    tick(read, '2026-11-24'),
  ]);
  await inject(page, 'mood_checkin', [
    { local_date: '2026-11-23', mood: 3, energy: null },
    { local_date: '2026-11-24', mood: 4, energy: null },
    { local_date: '2026-11-25', mood: 4, energy: null },
    { local_date: '2026-11-26', mood: 2, energy: null },
  ]);
  // Leave the app before the clock jumps: an open session would see its token expire and refresh it.
  await page.goto('about:blank');
  await page.clock.setFixedTime(now);
}

test.describe('Results', () => {
  test('shows last week: the summary, the habit table, the mood row and the review @laptop', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/results');
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText('23 – 29 November')).toBeVisible();
    await expect(page).toHaveTitle('Results · GritHouse');
    const sum = page.locator('.res-sum');
    await expect(sum).toContainText('A goal-consistent week');
    await expect(sum).toContainText('1 of 1');
    await expect(sum).toContainText(
      'linked habit hit its weekly target. Stretch moved Get fit from 0 to 3.',
    );
    const table = page.getByRole('table', { name: 'Habits' });
    await expect(table.getByRole('row')).toHaveCount(3);
    const stretch = table.getByRole('row').filter({ hasText: 'Stretch' });
    await expect(stretch).toContainText('→ Get fit');
    await expect(stretch).toContainText('3/3');
    await expect(stretch).toContainText('Hit');
    const read = table.getByRole('row').filter({ hasText: 'Read' });
    await expect(read).toContainText('Not linked to a goal');
    await expect(read).toContainText('1/3');
    await expect(read).toContainText('2 short');
    await expect(page.getByText('4 of 7 days')).toBeVisible();
    await expect(page.getByText('Average 3.3')).toBeVisible();
    await expect(page.getByRole('img', { name: 'Monday: Okay, 3' })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Sunday: no mood logged' })).toBeVisible();
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Export' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a short habit is plain text, never red', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/results');
    const colour = await page.getByText('2 short').evaluate((el) => getComputedStyle(el).color);
    expect(colour).not.toMatch(/200, 41, 15/);
  });

  test('opening it on a Sunday earns the review once, and the level line counts it', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/');
    const before = await page.locator('.level-line').filter({ visible: true }).innerText();
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await expect.poll(async () => (await reviews(page)).length).toBe(1);
    expect((await reviews(page))[0]!.ref_id).toBe('2026-11-23');
    await page.reload();
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await page.goto('/results');
    await page.waitForTimeout(500);
    expect(await reviews(page)).toHaveLength(1);
    await page.goto('/');
    const after = await page.locator('.level-line').filter({ visible: true }).innerText();
    expect(after).not.toBe(before);
  });

  test('says Reviewed without the XP once the game is off', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await page.getByRole('switch', { name: 'Game layer' }).click();
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday', { exact: true })).toBeVisible();
    await expect(page.getByText('+25 XP')).toHaveCount(0);
  });

  test('on any other day it shows the week and earns nothing', async ({ page }) => {
    await seedWeeks(page, SATURDAY);
    await page.goto('/results');
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText('23 – 29 November')).toBeVisible();
    await expect(page.getByText('Reviewed on Sunday')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Export' })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await reviews(page)).toHaveLength(0);
  });

  test('steps back and forward between weeks and stops at the first and the last', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY, true);
    await page.goto('/results');
    const prev = page.getByRole('button', { name: 'Previous week' });
    const next = page.getByRole('button', { name: 'Next week' });
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(prev).toHaveAttribute('aria-disabled', 'false');
    await prev.click();
    await expect(page.getByText('16 – 22 November')).toBeVisible();
    await expect(h1(page, 'Results')).toBeVisible();
    await expect(
      page.getByRole('table', { name: 'Habits' }).getByRole('row').filter({ hasText: 'Stretch' }),
    ).toContainText('1/3');
    await expect(prev).toHaveAttribute('aria-disabled', 'true');
    // Playwright waits for an aria-disabled control to be enabled, so the tap is forced.
    await prev.click({ force: true });
    await expect(page.getByText('16 – 22 November')).toBeVisible();
    await next.click();
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText('23 – 29 November')).toBeVisible();
    await expect(page.locator('.res-sum')).toContainText('Stretch moved Get fit from 1 to 4.');
    // Looking at an older week earned nothing: one review, for the week it opened on.
    expect((await reviews(page)).map((e) => e.ref_id)).toEqual(['2026-11-23']);
  });

  test('the Export link goes to Settings', async ({ page }) => {
    await seedWeeks(page, SATURDAY);
    await page.goto('/results');
    await page.getByRole('link', { name: 'Export' }).click();
    await expect(h1(page, 'Settings')).toBeVisible();
  });

  test('the first week with nothing ended yet is the empty state, and earns no review', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Stretch');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
    await page.getByRole('button', { name: /^Stretch,/ }).click();
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    await page.clock.setFixedTime(SUNDAY);
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'Nothing to count yet.' })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await reviews(page)).toHaveLength(0);
  });

  test('stays inside the screen and breaks no word at 320 px and 200% text', async ({ page }) => {
    await seedWeeks(page, SUNDAY, true);
    await page.setViewportSize({ width: 320, height: 700 });
    for (const scale of ['100%', '200%']) {
      await page.goto('/results');
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expect(page.getByRole('table', { name: 'Habits' })).toBeVisible();
      await expectNoHorizontalOverflow(page, scale);
      expect(await splitWords(page, 'main'), scale).toEqual([]);
    }
    await expectNoAxeViolations(page);
  });
});

test.describe('the Sunday banner', () => {
  test('shows on Today on a Sunday and Review opens Results @laptop', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/');
    const banner = page.locator('.banner.signal').filter({ visible: true });
    await expect(banner).toContainText('It’s Sunday. Your week is ready to review.');
    await expectNoAxeViolations(page);
    await banner.getByRole('link', { name: 'Review' }).click();
    await expect(h1(page, 'Last week')).toBeVisible();
  });

  test('is left out on any other day and on a past day', async ({ page }) => {
    await seedWeeks(page, SATURDAY);
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Stretch,/ })).toBeVisible();
    await expect(page.locator('.banner.signal')).toHaveCount(0);
    await page.clock.setFixedTime(SUNDAY);
    await page.goto('/');
    await expect(page.locator('.banner.signal').filter({ visible: true })).toHaveCount(1);
    await page.getByRole('button', { name: /Thu/ }).first().click();
    await expect(page.locator('.banner.signal')).toHaveCount(0);
  });
});

test.describe('Export', () => {
  test('gives everything as JSON, one table after another @laptop', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('grithouse-export-2026-12-06.json');
    const out = JSON.parse(readFileSync((await file.path())!, 'utf8'));
    expect(out.app).toBe('grithouse');
    expect(out.user_id).toBe(USER.id);
    expect(out.tables.habit.map((h: { name: string }) => h.name).sort()).toEqual([
      'Read',
      'Stretch',
    ]);
    expect(out.tables.checkin).toHaveLength(4);
    expect(out.tables.mood_checkin).toHaveLength(4);
    expect(out.tables.goal).toHaveLength(1);
    expect(out.tables.habit_goal_link).toHaveLength(1);
    expect(out.tables).not.toHaveProperty('push_subscription');
  });

  test('gives everything as one CSV with a table column @laptop', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('grithouse-export-2026-12-06.csv');
    const lines = readFileSync((await file.path())!, 'utf8')
      .trimEnd()
      .split('\r\n');
    expect(lines[0]!.startsWith('table,id,user_id,')).toBe(true);
    const tables = lines.slice(1).map((l) => l.split(',')[0]);
    expect(tables.filter((t) => t === 'habit')).toHaveLength(2);
    expect(tables.filter((t) => t === 'checkin')).toHaveLength(4);
    expect(lines.some((l) => l.includes(',Stretch,'))).toBe(true);
  });

  test('works with no connection, from what is on the device', async ({ page, context }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    await context.setOffline(true);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON' }).click();
    expect((await download).suggestedFilename()).toBe('grithouse-export-2026-12-06.json');
  });

  test('the Export row stays inside the screen at 320 px and 200% text, and has no axe issue', async ({
    page,
  }) => {
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'settings 200%');
    expect(await splitWords(page, 'main')).toEqual([]);
  });
});
