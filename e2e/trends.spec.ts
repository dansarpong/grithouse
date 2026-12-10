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

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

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

/** Two habits made on 5 October (three weeks later ticks and moods written straight in), then back to Sunday 6 December. */
async function seedHistory(page: Page) {
  await page.clock.setFixedTime(new Date('2026-10-05T10:00:00Z'));
  for (const name of ['Stretch', 'Read']) {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Times a week', exact: true }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
  }
  const habits = await readTable<{ id: string; name: string }>(page, 'habit');
  const id = (n: string) => habits.find((h) => h.name === n)!.id;
  const tick = (habit: string, local_date: string) => ({
    habit_id: id(habit),
    local_date,
    value: 1,
    action: 'add',
  });
  await inject(page, 'checkin', [
    ...['2026-10-06', '2026-10-08', '2026-10-09'].map((d) => tick('Stretch', d)),
    ...['2026-11-23', '2026-11-25', '2026-11-27', '2026-12-01', '2026-12-03'].map((d) =>
      tick('Stretch', d),
    ),
    tick('Read', '2026-11-24'),
  ]);
  await inject(page, 'mood_checkin', [
    { local_date: '2026-11-23', mood: 3, energy: null },
    { local_date: '2026-11-24', mood: 4, energy: null },
    { local_date: '2026-12-01', mood: 4, energy: null },
    { local_date: '2026-12-02', mood: 2, energy: null },
  ]);
  await page.goto('about:blank');
  await page.clock.setFixedTime(FIXED_NOW);
}

test('Trends shows three charts with a table for the targets and an outlined current week @laptop', async ({
  page,
  isMobile,
}) => {
  await seedHistory(page);
  await page.goto('/trends');
  await expect(h1(page, 'Trends')).toBeVisible();
  await expect(page).toHaveTitle('Trends · GritHouse');
  await expect(page.getByText('Weekly targets hit', { exact: true })).toBeVisible();
  await expect(page.getByText('Check-ins per week', { exact: true })).toBeVisible();
  await expect(page.getByText('Mood, weekly average', { exact: true })).toBeVisible();
  await expect(page.getByText('Rough 1 – Great 5')).toBeVisible();
  await expect(
    page.getByRole('img', { name: /^Weekly targets hit, last 12 weeks: between \d+ and \d+ of 2/ }),
  ).toBeVisible();
  await expect(page.getByText('This week, so far').first()).toBeVisible();
  await expect(page.locator('.tr-bar.current')).toHaveCount(3);
  if (!isMobile)
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Trends' }),
    ).toBeVisible();

  const toggle = page.getByRole('button', { name: 'Show as table' });
  await expect(toggle).toHaveCount(3);
  await expect(toggle.first()).toHaveAttribute('aria-expanded', 'false');
  await toggle.first().click();
  await expect(page.getByRole('button', { name: 'Hide table' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const table = page.getByRole('table');
  await expect(table.getByRole('columnheader', { name: 'Targets hit' })).toBeVisible();
  await expect(table.getByRole('row', { name: /This week, so far/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Week of 23 Nov\s+1 of 2/ })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('a tap on a bar shows its row above the chart', async ({ page }) => {
  await seedHistory(page);
  await page.goto('/trends');
  const bars = page.locator('.tr-chart').first().locator('.tr-bars > *');
  await bars.nth(5).click();
  await expect(page.locator('.tr-line').first()).toContainText('Week of');
  await bars.nth(5).click();
  await expect(page.locator('.tr-line')).toHaveCount(0);
  await page.locator('.tr-chart').nth(1).locator('.tr-bars > *').nth(5).click();
  await expect(page.locator('.tr-line').first()).toContainText(/Week of .+ · \d+ check-ins?$/);
});

test('the ranges change the bars: 26 weeks for 6 months, 12 months in Year', async ({ page }) => {
  await seedHistory(page);
  await page.goto('/trends');
  const first = page.locator('.tr-chart').first().locator('.tr-bars > *');
  await expect(first).toHaveCount(9);
  const range = page.getByRole('group', { name: 'Range' });
  await expect(range.getByRole('button', { name: '12 weeks' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await range.getByRole('button', { name: '6 months' }).click();
  await expect(page.getByRole('img', { name: /last 6 months/ }).first()).toBeVisible();
  await range.getByRole('button', { name: 'Year' }).click();
  await expect(page.getByText('Monthly targets hit', { exact: true })).toBeVisible();
  await expect(page.getByText('This month, so far').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /last 12 months/ }).first()).toBeVisible();
  await expect(page.getByText('% of targets due')).toBeVisible();
  await expect(page.getByText('Check-ins per month', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Show as table' }).nth(1).click();
  const months = page.getByRole('table');
  await expect(months.getByRole('columnheader', { name: 'Month' })).toBeVisible();
  await expect(months.getByRole('columnheader', { name: 'Check-ins' })).toBeVisible();
  await expect(months.getByRole('row', { name: /This month, so far/ })).toBeVisible();
  await expectNoAxeViolations(page);
});

test('an account under a full week sees the empty line and no charts', async ({ page }) => {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill('Stretch');
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
  await page.goto('/trends');
  await expect(page.getByText('Trends start after your first full week.')).toBeVisible();
  await expect(page.getByRole('img')).toHaveCount(0);
  await expectNoAxeViolations(page);
});

test('More lists Trends', async ({ page }) => {
  await page.goto('/more');
  await page.getByRole('link', { name: /^Trends/ }).click();
  await expect(h1(page, 'Trends')).toBeVisible();
});

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('the charts and the range control reflow without overflow or split words', async ({
    page,
  }) => {
    await seedHistory(page);
    await page.goto('/trends');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expect(h1(page, 'Trends')).toBeVisible();
    await page.getByRole('button', { name: 'Show as table' }).first().click();
    await expectNoHorizontalOverflow(page, 'Trends at 200%');
    expect(await splitWords(page)).toEqual([]);
    await page.getByRole('group', { name: 'Range' }).getByRole('button', { name: 'Year' }).click();
    await expectNoHorizontalOverflow(page, 'Trends Year at 200%');
    expect(await splitWords(page)).toEqual([]);
  });
});
