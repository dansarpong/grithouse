import { expect, test, type Page } from '@playwright/test';
import { addRows, patchRows, readTable, seedSession } from './helpers';

// A cancelled week-start change keeps the XP of the ticks made while it was pending, and only those.
// The clock starts Wednesday 9 December 2026: Thursday from the 10th makes Monday 7 to Wednesday 9 a
// three-day week, which three ticks hit. By Tuesday 15th the Monday rule has closed that week at 3 of 7.

const NOW = new Date('2026-12-09T10:00:00Z');
const LATER = new Date('2026-12-15T10:00:00Z');
test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const stamp = (ms: number) => `${ms.toString(16).padStart(12, '0')}-0000-e2e`;
const xp = async (page: Page) => {
  const text = (await page.locator('.level-xp').first().textContent()) ?? '';
  return Number(/^(\d+)/.exec(text)![1]);
};

async function habitWithTicks(page: Page, stampAt: number) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill('Walk');
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
  await page.getByRole('button', { name: /^Walk, not done today/ }).click();
  await expect
    .poll(async () => (await readTable<{ local_date: string }>(page, 'checkin')).length)
    .toBe(1);
  await patchRows(page, 'habit_schedule', { effective_from: '2026-12-01' });
  const [template] = await readTable<Record<string, unknown>>(page, 'checkin');
  await addRows(
    page,
    'checkin',
    [7, 8].map((d) => ({
      ...template,
      id: `0190eeee-0000-7000-8000-0000000000${d}0`,
      local_date: `2026-12-${String(d).padStart(2, '0')}`,
      created_hlc: stamp(stampAt),
      updated_hlc: stamp(stampAt),
    })),
  );
}

async function choose(page: Page, day: string, button: string) {
  await page.goto('/appearance/week-start');
  await expect(h1(page, 'Week starts on')).toBeVisible();
  await page.getByRole('radio', { name: day }).check();
  await page.getByRole('button', { name: button }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Weeks (now|still) start/ }),
  ).toBeVisible();
}

test('cancelling first, then ticking, pays only the ticks (30, no week bonus)', async ({
  page,
}) => {
  await habitWithTicks(page, NOW.getTime() + 60_000);
  await choose(page, 'Thursday', 'Start weeks on Thursday');
  await choose(page, 'Monday', 'Keep weeks starting on Monday');
  await page.clock.setFixedTime(LATER);
  await page.goto('/');
  await expect(h1(page, 'Today')).toBeVisible();
  await expect.poll(() => xp(page)).toBe(30);
});

test('ticking first, then cancelling four times, keeps the short week paid', async ({ page }) => {
  await habitWithTicks(page, NOW.getTime() - 60_000);
  await choose(page, 'Thursday', 'Start weeks on Thursday');
  for (const day of ['Friday', 'Saturday', 'Sunday'])
    await choose(page, day, `Start weeks on ${day}`);
  await choose(page, 'Monday', 'Keep weeks starting on Monday');
  await page.clock.setFixedTime(LATER);
  await page.goto('/');
  await expect(h1(page, 'Today')).toBeVisible();
  await expect.poll(() => xp(page)).toBeGreaterThanOrEqual(80);
});
