import { readFileSync } from 'node:fs';
import { setGame } from './game-level';
import { expect, test, type Page } from '@playwright/test';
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
import { unzip } from '../src/core/zip.test-helpers';

test.use({ timezoneId: 'Africa/Accra' });

// Sunday 6 December 2026: Results opens on the week ending today, 30 November – 6 December.
const SUNDAY = FIXED_NOW;
// Monday to Saturday it opens on the week that ended last Sunday.
const SATURDAY = new Date('2026-12-05T10:00:00Z');
const TUESDAY = new Date('2026-12-08T10:00:00Z');
const NEXT_SUNDAY = new Date('2026-12-13T10:00:00Z');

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
              id: crypto.randomUUID(),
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
 * ticks and moods written into the weeks of 23 and 30 November. Leaves the clock on `now`.
 */
async function seedWeeks(page: Page, now: Date) {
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
    tick(stretch, '2026-11-23'),
    tick(stretch, '2026-11-25'),
    tick(stretch, '2026-11-27'),
    tick(read, '2026-11-24'),
    tick(stretch, '2026-11-30'),
    tick(stretch, '2026-12-01'),
    tick(stretch, '2026-12-03'),
    tick(read, '2026-12-01'),
  ]);
  await inject(page, 'mood_checkin', [
    { local_date: '2026-11-23', mood: 3, energy: null },
    { local_date: '2026-11-24', mood: 4, energy: null },
    { local_date: '2026-11-25', mood: 4, energy: null },
    { local_date: '2026-11-26', mood: 2, energy: null },
    { local_date: '2026-11-30', mood: 3, energy: null },
    { local_date: '2026-12-01', mood: 4, energy: null },
    { local_date: '2026-12-02', mood: 4, energy: null },
    { local_date: '2026-12-03', mood: 2, energy: null },
  ]);
  // Leave the app before the clock jumps: an open session would see its token expire and refresh it.
  await page.goto('about:blank');
  await page.clock.setFixedTime(now);
}

/** The week of Monday 30 November to Sunday 6 December that Results opens on, as the first test reads it. */
const THIS_WEEK = '30 November – 6 December';
const LAST_WEEK = '23 – 29 November';

test.describe('Results', () => {
  test('on a Sunday shows this week: the summary, the habit table, the mood row and the review @laptop', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/results');
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(page).toHaveTitle('Results · GritHouse');
    const sum = page.locator('.res-sum');
    await expect(sum).toContainText('A goal-consistent week');
    await expect(sum).toContainText('1 of 1');
    await expect(sum).toContainText(
      'linked habit hit its weekly target. Stretch moved Get fit from 3 to 6.',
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
    await expect(page.getByText('Average 3.3 (Okay).')).toBeVisible();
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

  test('on a Sunday it earns the review once, for the week it opens on', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/');
    const before = await page.locator('.level-line').filter({ visible: true }).innerText();
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await expect.poll(async () => (await reviews(page)).length).toBe(1);
    expect((await reviews(page))[0]!.ref_id).toBe('2026-11-30');
    await page.reload();
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await expect.poll(async () => (await reviews(page)).length).toBe(1);
    await page.goto('/');
    const after = await page.locator('.level-line').filter({ visible: true }).innerText();
    expect(after).not.toBe(before);
  });

  test('says Reviewed without the XP once the game is off', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday', { exact: true })).toBeVisible();
    await expect(page.getByText('+25 XP')).toHaveCount(0);
  });

  test('on a Saturday it opens on last week and reviews that one', async ({ page }) => {
    await seedWeeks(page, SATURDAY);
    await page.goto('/results');
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText(LAST_WEEK)).toBeVisible();
    await expect(page.getByText('Reviewed on Saturday · +25 XP')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Export' })).toBeVisible();
    await expect
      .poll(async () => (await reviews(page)).map((e) => e.ref_id))
      .toEqual(['2026-11-23']);
  });

  test('a missed Sunday can be reviewed on Tuesday, and older weeks never are', async ({
    page,
  }) => {
    await seedWeeks(page, TUESDAY);
    await page.goto('/results');
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(page.getByText('Reviewed on Tuesday · +25 XP')).toBeVisible();
    await expect
      .poll(async () => (await reviews(page)).map((e) => e.ref_id))
      .toEqual(['2026-11-30']);
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(h1(page, '2 weeks ago')).toBeVisible();
    await expect(page.getByText(LAST_WEEK)).toBeVisible();
    await expect(page.getByText(/Reviewed on/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Export' })).toBeVisible();
    expect((await reviews(page)).map((e) => e.ref_id)).toEqual(['2026-11-30']);
  });

  test('a week past its Saturday is not reviewed when it is looked at', async ({ page }) => {
    await seedWeeks(page, NEXT_SUNDAY);
    await page.goto('/results');
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText('7 – 13 December')).toBeVisible();
    await expect
      .poll(async () => (await reviews(page)).map((e) => e.ref_id))
      .toEqual(['2026-12-07']);
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(page.getByText(/Reviewed on/)).toHaveCount(0);
    expect((await reviews(page)).map((e) => e.ref_id)).toEqual(['2026-12-07']);
  });

  test('steps back to the first week with a habit, not the first tick, and stops there', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/results');
    const prev = page.getByRole('button', { name: 'Previous week' });
    const next = page.getByRole('button', { name: 'Next week' });
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await expect(prev).toHaveAttribute('aria-disabled', 'false');
    await prev.click();
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText(LAST_WEEK)).toBeVisible();
    await expect(page.locator('.res-sum')).toContainText('Stretch moved Get fit from 0 to 3.');
    await prev.click();
    await expect(h1(page, '2 weeks ago')).toBeVisible();
    await expect(page.getByText('16 – 22 November')).toBeVisible();
    await expect(
      page.getByRole('table', { name: 'Habits' }).getByRole('row').filter({ hasText: 'Stretch' }),
    ).toContainText('0/3');
    await expect(prev).toHaveAttribute('aria-disabled', 'true');
    // Playwright waits for an aria-disabled control to be enabled, so the tap is forced.
    await prev.click({ force: true });
    await expect(page.getByText('16 – 22 November')).toBeVisible();
    await next.click();
    await next.click();
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    // Looking at older weeks earned nothing: one review, for the week it opened on.
    expect((await reviews(page)).map((e) => e.ref_id)).toEqual(['2026-11-30']);
  });

  test('adds the year to a week outside the current one', async ({ page }) => {
    await seedWeeks(page, new Date('2027-01-03T10:00:00Z'));
    await page.goto('/results');
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText('28 December 2026 – 3 January 2027')).toBeVisible();
    await page.getByRole('button', { name: 'Previous week' }).click();
    await expect(page.getByText('21 – 27 December 2026')).toBeVisible();
  });

  test('keeps an archived habit in the weeks it ran, ticked or not', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    const stamp = `${Date.parse('2026-12-02T12:00:00Z').toString(16).padStart(12, '0')}-0000-e2e`;
    await page.goto('/');
    await patchRows(page, 'habit', { archived: true, field_hlc: { archived: stamp } });
    await page.goto('/results');
    const table = page.getByRole('table', { name: 'Habits' });
    await expect(table.getByRole('row')).toHaveCount(3);
    await expect(page.locator('.res-sum')).toContainText('1 of 1');
  });

  test('a week with no habit running says so, under the table head', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    const stamp = `${Date.parse('2026-11-17T12:00:00Z').toString(16).padStart(12, '0')}-0000-e2e`;
    await page.goto('/');
    await patchRows(page, 'habit', { archived: true, field_hlc: { archived: stamp } });
    await page.goto('/results');
    await expect(page.getByText('No habits ran that week.')).toBeVisible();
    await expect(page.locator('.res-sum')).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Habit' })).toBeVisible();
  });

  test('the Export link goes to Settings', async ({ page }) => {
    await seedWeeks(page, SATURDAY);
    await page.goto('/results');
    await page.getByRole('link', { name: 'Export' }).click();
    await expect(h1(page, 'Settings')).toBeVisible();
  });

  test('with no habit it is the empty state, earns no review and has no banner @laptop', async ({
    page,
  }) => {
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'Nothing to count yet.' })).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(h1(page, 'Results')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Previous week' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next week' })).toHaveCount(0);
    await expectNoAxeViolations(page);
    await page.goto('/');
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(page.locator('.banner.signal')).toHaveCount(0);
    expect(await reviews(page)).toHaveLength(0);
  });

  test('the laptop empty state is one column with a Go to Today as wide as its words @laptop', async ({
    page,
  }) => {
    test.skip(!(page.viewportSize()!.width >= 1024), 'laptop only');
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'Nothing to count yet.' })).toBeVisible();
    const body = await page.locator('.page-body').boundingBox();
    expect(body!.width).toBeLessThanOrEqual(560.5);
    const go = await page.getByRole('link', { name: 'Go to Today' }).boundingBox();
    expect(go!.width).toBeLessThan(300);
  });

  test('stacks the table, keeps the footer and the squares level and stays inside the screen at 320 px and 200% text', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.setViewportSize({ width: 320, height: 700 });
    for (const scale of ['100%', '200%']) {
      await page.goto('/results');
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expect(page.getByRole('table', { name: 'Habits' })).toBeVisible();
      await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
      await expectNoHorizontalOverflow(page, scale);
      expect(await splitWords(page, 'main'), scale).toEqual([]);
      const level = await page.evaluate(() => {
        const out: Record<string, number> = {};
        const row = document.querySelector('.res-row:not(.head)')!;
        const name = row.querySelector('b')!.getBoundingClientRect();
        const sq = row.querySelector('i')!.getBoundingClientRect();
        // The square is level with the name's first line: its centre is inside that line.
        const line = parseFloat(getComputedStyle(row.querySelector('b')!).lineHeight);
        out.square = sq.top + sq.height / 2 - name.top - line / 2;
        out.head =
          getComputedStyle(document.querySelector('.res-row.head')!).display === 'none' ? 1 : 0;
        const foot = document.querySelector('.res-foot')!;
        const text = foot.querySelector('.res-rev span')!.getBoundingClientRect();
        const star = foot.querySelector('.res-rev svg')!.getBoundingClientRect();
        const link = foot.querySelector('a')!.getBoundingClientRect();
        const fl = parseFloat(getComputedStyle(foot.querySelector('.res-rev span')!).lineHeight);
        out.star = star.top + star.height / 2 - text.top - fl / 2;
        out.under = link.top >= text.bottom - 1 ? 1 : 0;
        out.linkRight = Math.abs(link.right - foot.getBoundingClientRect().right);
        out.linkHeight = link.height;
        return out;
      });
      expect(Math.abs(level.square!), scale).toBeLessThanOrEqual(2.5);
      expect(Math.abs(level.star!), scale).toBeLessThanOrEqual(2.5);
      expect(level.head, scale).toBe(scale === '100%' ? 1 : 1);
      if (scale === '200%') {
        expect(level.under).toBe(1);
        expect(level.linkRight).toBeLessThanOrEqual(1);
        expect(level.linkHeight).toBeGreaterThanOrEqual(44);
      }
    }
    await expectNoAxeViolations(page);
  });

  test('a laptop puts the summary and table beside Mood and the footer @laptop', async ({
    page,
  }) => {
    test.skip(!(page.viewportSize()!.width >= 1024), 'laptop only');
    await seedWeeks(page, SUNDAY);
    await page.goto('/results');
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    const box = (sel: string) => page.locator(sel).filter({ visible: true }).first().boundingBox();
    const left = (await box('.res-left'))!;
    const aside = (await box('.res-aside'))!;
    const rule = (await box('.title-row'))!;
    expect(left.width).toBeLessThanOrEqual(720.5);
    expect(aside.width).toBeLessThanOrEqual(400.5);
    expect(aside.x).toBeGreaterThan(left.x + left.width - 1);
    expect(aside.x + aside.width).toBeLessThanOrEqual(rule.x + rule.width + 0.5);
    // The two columns' content stays inside the title rule.
    const body = (await box('.res-body'))!;
    expect(Math.abs(body.x + body.width - (rule.x + rule.width))).toBeLessThanOrEqual(1);
    await expect(page.getByRole('link', { name: 'Results' }).first()).toBeVisible();
  });
});

test.describe('the Sunday banner', () => {
  test('shows on Today on a Sunday and Review opens Results, after which it is gone @laptop', async ({
    page,
  }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/');
    const banner = page.locator('.banner.signal').filter({ visible: true });
    await expect(banner).toContainText('It’s Sunday. Your week is ready to review.');
    await expectNoAxeViolations(page);
    await banner.getByRole('link', { name: 'Review' }).click();
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await page.goto('/');
    await expect(h1(page, 'Today')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Stretch,/ })).toBeVisible();
    await expect(page.locator('.banner.signal')).toHaveCount(0);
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

test.describe('in a time zone behind UTC', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });

  test('Results and the banner follow the local day around midnight', async ({ page }) => {
    // 23:30 on Saturday 5 December in Los Angeles is already Sunday in UTC.
    await seedWeeks(page, new Date('2026-12-06T07:30:00Z'));
    await page.goto('/');
    await expect(page.getByRole('button', { name: /^Stretch,/ })).toBeVisible();
    await expect(page.locator('.banner.signal')).toHaveCount(0);
    await page.goto('/results');
    await expect(h1(page, 'Last week')).toBeVisible();
    await expect(page.getByText(LAST_WEEK)).toBeVisible();
    await expect(page.getByText('Reviewed on Saturday · +25 XP')).toBeVisible();
    await expect
      .poll(async () => (await reviews(page)).map((e) => e.ref_id))
      .toEqual(['2026-11-23']);
    // Half past midnight, Sunday 6 December in Los Angeles.
    await page.goto('about:blank');
    await page.clock.setFixedTime(new Date('2026-12-06T08:30:00Z'));
    await page.goto('/');
    await expect(page.locator('.banner.signal').filter({ visible: true })).toContainText(
      'It’s Sunday',
    );
    await page.goto('/results');
    await expect(h1(page, 'This week')).toBeVisible();
    await expect(page.getByText(THIS_WEEK)).toBeVisible();
    await expect(page.getByText('Reviewed on Sunday · +25 XP')).toBeVisible();
    await expect
      .poll(async () => (await reviews(page)).map((e) => e.ref_id).sort())
      .toEqual(['2026-11-23', '2026-11-30']);
  });
});

test.describe('Export', () => {
  test('gives everything as JSON, one array per table @laptop', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('grithouse-2026-12-06.json');
    const out = JSON.parse(readFileSync((await file.path())!, 'utf8'));
    expect(out.app).toBe('grithouse');
    expect(out.user_id).toBe(USER.id);
    expect(out.tables.habit.map((h: { name: string }) => h.name).sort()).toEqual([
      'Read',
      'Stretch',
    ]);
    expect(out.tables.checkin).toHaveLength(8);
    expect(out.tables.mood_checkin).toHaveLength(8);
    expect(out.tables.goal).toHaveLength(1);
    expect(out.tables.habit_goal_link).toHaveLength(1);
    expect(out.tables).not.toHaveProperty('push_subscription');
    const toast = page.getByRole('status');
    await expect(toast).toContainText('Export ready');
    await expect(toast).toContainText('grithouse-2026-12-06.json');
    await expect(toast.getByRole('button', { name: /undo/i })).toHaveCount(0);
  });

  test('gives a zip with one CSV per table', async ({ page }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'CSV' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('grithouse-2026-12-06-csv.zip');
    const files = unzip(new Uint8Array(readFileSync((await file.path())!)));
    const text = (name: string) =>
      new TextDecoder('utf-8', { ignoreBOM: true }).decode(
        files.find((f) => f.name === name)!.data,
      );
    expect(files.map((f) => f.name)).toContain('habit.csv');
    expect(files.map((f) => f.name)).not.toContain('push_subscription.csv');
    for (const f of files) expect([...f.data.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const habit = text('habit.csv').trimEnd().split('\r\n');
    expect(habit[0]!.startsWith('﻿id,user_id,')).toBe(true);
    expect(habit).toHaveLength(3);
    expect(habit.some((l) => l.includes(',Stretch,'))).toBe(true);
    expect(text('checkin.csv').trimEnd().split('\r\n')).toHaveLength(9);
    await expect(page.getByRole('status')).toContainText('grithouse-2026-12-06-csv.zip');
  });

  test('works with no connection, from what is on the device', async ({ page, context }) => {
    await seedWeeks(page, SUNDAY);
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'JSON' }).click();
    expect((await download).suggestedFilename()).toBe('grithouse-2026-12-06.json');
  });

  test.describe('busy and failed', () => {
    test.use({ serviceWorkers: 'block' });

    test('the tapped button is busy and the other waits, then the toast names the file', async ({
      page,
    }) => {
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route(/\/assets\/export-[\w-]+\.js/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto('/settings');
      const json = page.getByRole('button', { name: 'JSON' });
      await json.click();
      const busy = page.getByRole('button', { name: 'Preparing…' });
      await expect(busy).toHaveAttribute('aria-busy', 'true');
      await expect(page.getByRole('button', { name: 'CSV' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      // A second tap on the waiting button does nothing.
      await page.getByRole('button', { name: 'CSV' }).click({ force: true });
      const download = page.waitForEvent('download');
      release();
      expect((await download).suggestedFilename()).toBe('grithouse-2026-12-06.json');
      await expect(page.getByRole('button', { name: 'JSON' })).toHaveAttribute(
        'aria-busy',
        'false',
      );
      await expect(page.getByRole('status')).toContainText('Export ready');
    });

    test('a failure is an alert above the buttons, and the next tap clears it', async ({
      page,
    }) => {
      let fail = true;
      let release!: () => void;
      const held = new Promise<void>((r) => (release = r));
      await page.route(/\/assets\/export-[\w-]+\.js/, async (route) => {
        if (fail) return route.abort();
        await held;
        return route.continue();
      });
      await page.goto('/settings');
      await page.getByRole('button', { name: 'JSON' }).click();
      const alert = page.getByRole('alert').filter({ hasText: 'The export couldn’t be made' });
      await expect(alert).toContainText('GritHouse couldn’t read your data on this device.');
      await expect(alert).toContainText('Tap JSON or CSV to try again.');
      const above = await alert.boundingBox();
      const buttons = await page.getByRole('button', { name: 'JSON' }).boundingBox();
      expect(above!.y + above!.height).toBeLessThanOrEqual(buttons!.y + 0.5);
      fail = false;
      await page.getByRole('button', { name: 'CSV' }).click();
      await expect(alert).toHaveCount(0);
      release();
    });
  });

  test('the Export row stacks its buttons at 320 px and 200% text, and has no axe issue', async ({
    page,
  }) => {
    await page.goto('/settings');
    await expect(page.getByText('Export everything')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'settings 200%');
    expect(await splitWords(page, 'main')).toEqual([]);
    const json = (await page.getByRole('button', { name: 'JSON' }).boundingBox())!;
    const csv = (await page.getByRole('button', { name: 'CSV' }).boundingBox())!;
    expect(csv.y).toBeGreaterThan(json.y + json.height - 1);
    expect(Math.abs(csv.x - json.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(csv.width - json.width)).toBeLessThanOrEqual(1);
    for (const box of [json, csv]) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    // The targets keep clear of each other once the layout has settled.
    expect(csv.y - (json.y + json.height)).toBeGreaterThanOrEqual(0);
    const nav = page.locator('.bottom-nav > a');
    await expect(nav).toHaveCount(5);
    const tabs: { x: number; y: number; width: number; height: number }[] = [];
    for (let i = 0; i < 5; i++) tabs.push((await nav.nth(i).boundingBox())!);
    for (const t of tabs) {
      expect(t.width).toBeGreaterThanOrEqual(44);
      expect(t.height).toBeGreaterThanOrEqual(44);
    }
    for (let i = 0; i < tabs.length; i++)
      for (let j = i + 1; j < tabs.length; j++) {
        const a = tabs[i];
        const b = tabs[j];
        const apart =
          a.x + a.width <= b.x + 0.5 ||
          b.x + b.width <= a.x + 0.5 ||
          a.y + a.height <= b.y + 0.5 ||
          b.y + b.height <= a.y + 0.5;
        expect(apart, `tabs ${i} and ${j} overlap`).toBe(true);
      }
    await expectNoAxeViolations(page);
  });

  test('Settings names the version and the license', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByText('Version 0.6 · AGPL-3.0')).toBeVisible();
  });
});
