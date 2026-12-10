import { expect, test, type Page } from '@playwright/test';
import { expectGame, gameGroup, setGame } from './game-level';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const line = (page: Page) => page.locator('.level-line').filter({ visible: true });
const card = (page: Page) => page.locator('.level-card').filter({ visible: true });

async function addHabit(page: Page, name: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Times a week', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

test.describe('Game intensity', () => {
  test('Off, Subtle and Full change Today and are stored with each change @laptop', async ({
    page,
  }) => {
    await addHabit(page, 'Stretch');
    await expect(line(page)).toBeVisible();
    await expect(card(page)).toHaveCount(0);

    await page.goto('/settings');
    await setGame(page, 'Full');
    await expectGame(page, 'Full');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/');
    await expect(card(page)).toBeVisible();
    await expect(line(page)).toHaveCount(0);
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: /^Stretch,/ }).click();
    await expect(page.getByText('+10 XP', { exact: true }).first()).toBeVisible();
    await expect(toast(page)).toContainText('Stretch done');
    // The card counts XP dated today, and the row's note goes with the next visit.
    await expect(card(page)).toContainText('+10 today');
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(2);
    await page.goto('/');
    await expect(line(page)).toHaveCount(0);
    await expect(card(page)).toHaveCount(0);

    await page.goto('/settings');
    await setGame(page, 'Subtle');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(3);
    await page.reload();
    await expectGame(page, 'Subtle');
    const rows = await readTable<{ game_intensity: string }>(page, 'user_settings');
    expect(rows[0]?.game_intensity).toBe('subtle');
    await page.goto('/');
    await expect(line(page)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('Settings lists Journal after Areas and before Your data @laptop', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.locator('.section-head .label', { hasText: /^Journal$/ })).toBeVisible();
    const labels = await page.locator('.section-head .label').allTextContents();
    expect(labels.indexOf('Journal')).toBe(labels.indexOf('Areas') + 1);
    expect(labels.indexOf('Your data')).toBe(labels.indexOf('Journal') + 1);
  });

  test('the same level again writes nothing', async ({ page }) => {
    await page.goto('/settings');
    await setGame(page, 'Off');
    await setGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
  });

  test('Off leaves out Quests and Achievements in More', async ({ page }) => {
    await page.goto('/more');
    await expect(page.getByRole('link', { name: /^Quests/ })).toBeVisible();
    await page.goto('/settings');
    await setGame(page, 'Off');
    await page.goto('/more');
    await expect(page.getByRole('link', { name: /^Quests/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Achievements/ })).toHaveCount(0);
  });

  test('More lists Trends, Today’s sections and Appearance and names', async ({ page }) => {
    await page.goto('/more');
    for (const name of ['Weekly results', 'Trends', 'Today’s sections', 'Appearance and names'])
      await expect(page.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
    await expect(page.getByRole('link', { name: /Game, data and account/ })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('on a laptop Customize leads Settings @laptop', async ({ page, isMobile }) => {
    test.skip(isMobile, 'laptop only');
    await page.goto('/settings');
    await expect(page.getByText('Customize', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Today’s sections' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Appearance and names' })).toBeVisible();
  });

  test('the control stacks at 320px and 200% text with no split words', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 2600 });
    await page.goto('/settings');
    await expect(gameGroup(page)).toBeVisible();
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await page.waitForTimeout(300);
    expect(await splitWords(page)).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });
});
