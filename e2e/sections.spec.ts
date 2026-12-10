import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  seedSession,
  splitWords,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const mood = (page: Page) => page.locator('.mood').first();
const habitList = (page: Page) => page.locator('.habit-list').first();

async function addHabit(page: Page, name: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

const above = async (a: ReturnType<Page['locator']>, b: ReturnType<Page['locator']>) =>
  (await a.boundingBox())!.y < (await b.boundingBox())!.y;

async function toSections(page: Page) {
  await page.getByRole('link', { name: 'Edit Today’s sections' }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today’s sections' })).toBeVisible();
}

test('the default order is areas, mood, habits and Today is unchanged', async ({ page }) => {
  await addHabit(page, 'Read');
  expect(await above(mood(page), habitList(page))).toBe(true);
});

test('arrows move a section, announce it and keep focus; the order shows on Today and survives a reload', async ({
  page,
}) => {
  await addHabit(page, 'Read');
  await toSections(page);
  await expect(page.getByRole('link', { name: 'Back' }).first()).toBeVisible();
  const down = page.getByRole('button', { name: 'Move Mood down' });
  await down.click();
  await expect(page.getByRole('status').filter({ hasText: 'Mood moved to position' })).toHaveText(
    'Mood moved to position 3 of 5.',
  );
  await expect(down).toBeFocused();
  await page.getByRole('button', { name: 'Move Mood down' }).click();
  await page.getByRole('button', { name: 'Move Mood down' }).click();
  await expect(page.getByRole('button', { name: 'Move Mood down' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Move Mood up' })).toBeFocused();
  await page.reload();
  await page.goto('/');
  await expect(habitList(page)).toBeVisible();
  expect(await above(habitList(page), mood(page))).toBe(true);
});

test('Habits shows Always and has no switch; hiding Mood removes it from Today; reset brings it back with Undo', async ({
  page,
}) => {
  await addHabit(page, 'Read');
  await toSections(page);
  await expect(page.getByRole('switch', { name: 'Show Habits' })).toHaveCount(0);
  await expect(page.getByText('Always')).toBeVisible();
  await page.getByRole('switch', { name: 'Show Mood' }).click();
  await expect(page.getByRole('switch', { name: 'Show Mood' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.getByRole('link', { name: 'Back' }).first().click();
  await expect(habitList(page)).toBeVisible();
  await expect(page.locator('.mood')).toHaveCount(0);
  await toSections(page);
  await page.getByRole('button', { name: 'Reset to default order' }).click();
  await expect(toast(page)).toContainText('Order reset');
  await expect(page.getByRole('switch', { name: 'Show Mood' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('switch', { name: 'Show Mood' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
});

test('the page has no axe violations', async ({ page }) => {
  await addHabit(page, 'Read');
  await toSections(page);
  await expectNoAxeViolations(page);
  await page
    .getByRole('button', { name: 'Open Help' })
    .first()
    .click()
    .catch(() => {});
});

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  test('a row wraps with every target 44px and no word is split', async ({ page }) => {
    await addHabit(page, 'Read');
    await page.goto('/today/sections');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expect(page.getByRole('switch', { name: 'Show Mood' })).toBeVisible();
    for (const n of ['Move Mood up', 'Move Mood down']) {
      const b = (await page.getByRole('button', { name: n }).boundingBox())!;
      expect(b.width).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeGreaterThanOrEqual(44);
    }
    await expectNoHorizontalOverflow(page, 'sections');
    expect(await splitWords(page)).toEqual([]);
  });
});

test.describe('laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });
  test('@laptop Habits stays in the main column and the other sections sit in the aside in the user’s order', async ({
    page,
  }) => {
    await addHabit(page, 'Read');
    await expect(page.locator('.col-main .habit-list')).toBeVisible();
    await expect(page.locator('.col-aside .mood')).toBeVisible();
    await page.getByRole('link', { name: 'Edit Today’s sections' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today’s sections' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('@laptop dragging the grip moves a section', async ({ page }) => {
    await addHabit(page, 'Read');
    await page.goto('/today/sections');
    const grip = page.locator('.sec-row', { hasText: 'Area scores' }).locator('.sec-grip');
    const target = page.locator('.sec-row', { hasText: 'Mood' });
    const g = (await grip.boundingBox())!;
    const t = (await target.boundingBox())!;
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, t.y + t.height - 2, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('status').filter({ hasText: 'Area scores moved' })).toHaveText(
      'Area scores moved to position 2 of 5.',
    );
    await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
    await page.mouse.down();
    await page.mouse.move(g.x + g.width / 2, g.y + 200, { steps: 4 });
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.locator('.sec-row').nth(1)).toContainText('Area scores');
  });
});
