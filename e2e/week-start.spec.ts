import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  openLow,
  readTable,
  seedSession,
  splitWords,
} from './helpers';

// Week start (M14, request #186). The clock is Wednesday 9 December 2026.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-09T10:00:00Z'));
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
const settings = async (page: Page) =>
  (
    await readTable<{ week_start: number; prefs: Record<string, unknown> }>(page, 'user_settings')
  )[0];

async function open(page: Page) {
  await page.goto('/appearance/week-start');
  await expect(h1(page, 'Week starts on')).toBeVisible();
  await expect(page.getByRole('radiogroup', { name: 'Week starts on' })).toBeVisible();
}

test.describe('the picker', () => {
  test('lists seven days, Monday chosen, and there is no button until another is chosen @laptop', async ({
    page,
  }) => {
    await open(page);
    await expect(page.getByRole('radio')).toHaveCount(7);
    await expect(page.getByRole('radio', { name: 'Monday' })).toBeChecked();
    await expect(page.getByRole('button', { name: /^Start weeks on/ })).toHaveCount(0);
    await page.getByRole('radio', { name: 'Sunday' }).check();
    await expect(page.getByRole('button', { name: 'Start weeks on Sunday' })).toBeVisible();
    await page.getByRole('radio', { name: 'Monday' }).check();
    await expect(page.getByRole('button', { name: /^Start weeks on/ })).toHaveCount(0);
    await expect(page.getByText(/^From /)).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('choosing Sunday shows when it begins and how the week ends, and saving keeps it @laptop', async ({
    page,
  }) => {
    await open(page);
    await page.getByRole('radio', { name: 'Sunday' }).check();
    await expect(page.getByText('From Sunday 13 December')).toBeVisible();
    await expect(
      page.getByText(
        'This week ends early, on Saturday, and counts as a short week. Past weeks don’t change.',
      ),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Start weeks on Sunday' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Weeks now start on Sunday' }),
    ).toBeVisible();
    await expect.poll(async () => (await settings(page))?.week_start).toBe(7);
    const row = (await settings(page))!;
    expect(row.prefs.week_starts).toEqual([
      ['2000-01-01', 1],
      ['2026-12-13', 7],
    ]);
    await page.reload();
    await expect(page.getByRole('radio', { name: 'Sunday' })).toBeChecked();
    await expect(page.getByText('From Sunday 13 December')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Start weeks on/ })).toHaveCount(0);
  });

  test('choosing the current start cancels a pending change', async ({ page }) => {
    await open(page);
    await page.getByRole('radio', { name: 'Sunday' }).check();
    await page.getByRole('button', { name: 'Start weeks on Sunday' }).click();
    await expect.poll(async () => (await settings(page))?.week_start).toBe(7);
    await page.getByRole('radio', { name: 'Monday' }).check();
    await expect(page.getByText('Weeks keep starting on Monday')).toBeVisible();
    await expect(
      page.getByText('The change to Sunday from 13 December is cancelled.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Keep weeks starting on Monday' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Weeks still start on Monday' }),
    ).toBeVisible();
    await expect.poll(async () => (await settings(page))?.week_start).toBe(1);
    expect((await settings(page))!.prefs.week_starts).toEqual([['2000-01-01', 1]]);
  });

  test('choosing again before it begins replaces the pending change', async ({ page }) => {
    await open(page);
    await page.getByRole('radio', { name: 'Sunday' }).check();
    await page.getByRole('button', { name: 'Start weeks on Sunday' }).click();
    await expect.poll(async () => (await settings(page))?.week_start).toBe(7);
    await page.getByRole('radio', { name: 'Thursday' }).check();
    await expect(page.getByText('From Thursday 10 December')).toBeVisible();
    await page.getByRole('button', { name: 'Start weeks on Thursday' }).click();
    await expect
      .poll(async () => (await settings(page))?.prefs.week_starts)
      .toEqual([
        ['2000-01-01', 1],
        ['2026-12-10', 4],
      ]);
  });

  test('reads at 320px and 200% text without a split word or sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page);
    await largeText(page);
    await page.getByRole('radio', { name: 'Wednesday' }).check();
    await expect(page.getByText(/^From /)).toBeVisible();
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page, 'week start');
  });
});

test.describe('strings follow the start', () => {
  test('the empty Results page names the first and last day', async ({ page }) => {
    await page.goto('/results');
    await expect(page.getByText('weekly target, Monday to Sunday.')).toBeVisible();
    await open(page);
    await page.getByRole('radio', { name: 'Saturday' }).check();
    await page.getByRole('button', { name: 'Start weeks on Saturday' }).click();
    await expect.poll(async () => (await settings(page))?.week_start).toBe(6);
    // Without a reload: the change is pending until the day it begins, so the words stay.
    await openLow(page, 'Results');
    await expect(page.getByText('weekly target, Monday to Sunday.')).toBeVisible();
  });
});
