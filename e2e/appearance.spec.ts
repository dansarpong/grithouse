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
const html = (page: Page, attr: string) =>
  page.evaluate((a) => document.documentElement.getAttribute(a), attr);
const mainNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });

async function openAppearance(page: Page) {
  await page.goto('/appearance');
  await expect(page.getByRole('heading', { level: 1, name: 'Appearance and names' })).toBeVisible();
}

test.describe('first paint', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      if (!localStorage.getItem('gh.appearance'))
        localStorage.setItem(
          'gh.appearance',
          JSON.stringify({
            prefs: { theme: 'dark', accent: 'blue', spacing: 'compact' },
            hub: null,
          }),
        );
    });
  });

  test('theme, accent and spacing come from what this device last saw', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    expect(await html(page, 'data-theme')).toBe('dark');
    expect(await html(page, 'data-accent')).toBe('blue');
    expect(await html(page, 'data-spacing')).toBe('compact');
    await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute(
      'content',
      '#141412',
    );
  });
});

test('theme, accent and spacing apply at once and stay after a reload', async ({ page }) => {
  await openAppearance(page);
  expect(await html(page, 'data-accent')).toBeNull();
  await page.getByRole('button', { name: 'Dark' }).click();
  await page.getByRole('radio', { name: 'Green' }).click();
  await page.getByRole('button', { name: 'Compact' }).click();
  expect(await html(page, 'data-theme')).toBe('dark');
  expect(await html(page, 'data-accent')).toBe('green');
  expect(await html(page, 'data-spacing')).toBe('compact');
  await expect(page.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
  await expect(toast(page)).toHaveCount(0);

  await page.reload();
  expect(await html(page, 'data-theme')).toBe('dark');
  await expect(page.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('button', { name: 'Compact' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Light' }).click();
  expect(await html(page, 'data-theme')).toBeNull();
});

test('the accent group moves and chooses with the arrow keys', async ({ page }) => {
  await openAppearance(page);
  await page.getByRole('radio', { name: 'Red' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Blue' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: 'Blue' })).toBeFocused();
  expect(await html(page, 'data-accent')).toBe('blue');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('radio', { name: 'Ink' })).toHaveAttribute('aria-checked', 'true');
});

test('Match phone follows the phone while the page is open', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await openAppearance(page);
  await expect(page.getByText('Match phone · light now')).toBeVisible();
  expect(await html(page, 'data-theme')).toBeNull();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.getByText('Match phone · dark now')).toBeVisible();
  expect(await html(page, 'data-theme')).toBe('dark');
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.getByText(/Match phone ·/)).toHaveCount(0);
  expect(await html(page, 'data-theme')).toBeNull();
});

test('the names rows open their pages and show their values', async ({ page }) => {
  await openAppearance(page);
  const names = page.locator('.row-box');
  await expect(names).toContainText('Hub name');
  await expect(names).toContainText('GritHouse');
  await expect(names).toContainText('Week starts on');
  await expect(names).toContainText('Monday');
  await expect(names).toContainText('Default');
  await expect(names).not.toContainText('Custom');
  await expect(names).toContainText('Starter … Seasoned');
  await expect(names).toContainText('Rough … Great');
});

test('turning Tasks off leaves its tab, the + button and its pages out, and Undo brings them back', async ({
  page,
}) => {
  await openAppearance(page);
  await expect(mainNav(page).getByRole('link', { name: 'Tasks' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Capture to inbox' }).filter({ visible: true }),
  ).toBeVisible();
  await page.getByRole('switch', { name: 'Tasks and projects' }).click();
  await expect(toast(page)).toContainText('Tasks turned off');
  await expect(toast(page)).toContainText('Your tasks are kept.');
  await expect(mainNav(page).getByRole('link', { name: 'Tasks' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Capture to inbox' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('switch', { name: 'Tasks and projects' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await page.goto('/tasks');
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await expect(page.getByText('Tasks are off.')).toBeVisible();
  await page.getByRole('link', { name: 'Turn it on in Appearance and names' }).click();
  await expect(page).toHaveURL(/\/appearance$/);

  await page.getByRole('switch', { name: 'Tasks and projects' }).click();
  await expect(mainNav(page).getByRole('link', { name: 'Tasks' })).toBeVisible();
  await page.getByRole('switch', { name: 'Tasks and projects' }).click();
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('switch', { name: 'Tasks and projects' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
});

test('turning Journal off leaves its tab and page out', async ({ page }) => {
  await openAppearance(page);
  await page.getByRole('switch', { name: 'Journal', exact: true }).click();
  await expect(mainNav(page).getByRole('link', { name: 'Journal' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Journal tags' })).toHaveCount(0);
  await page.goto('/journal');
  await expect(page.getByText('Journal is off.')).toBeVisible();
  await page.goto('/settings/journal');
  await expect(page.getByText('Journal is off.')).toBeVisible();
});

test('with both modules off the bottom bar has three tabs on one row', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'The bottom bar is the phone layout');
  await openAppearance(page);
  await page.getByRole('switch', { name: 'Tasks and projects' }).click();
  await page.getByRole('switch', { name: 'Journal', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  await expect(nav).toHaveAttribute('data-tabs', '3');
  await expect(nav.getByRole('link')).toHaveText(['Today', 'Goals', 'More']);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const tops = await nav
    .getByRole('link')
    .evaluateAll((a) => a.map((x) => x.getBoundingClientRect().top));
  expect(new Set(tops.map(Math.round)).size).toBe(1);
});

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  test('the page reflows without sideways scrolling or split words', async ({ page }) => {
    await openAppearance(page);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await expectNoHorizontalOverflow(page, 'Appearance and names');
    expect(await splitWords(page)).toEqual([]);
    await page.getByRole('switch', { name: 'Tasks and projects' }).click();
    await expectNoHorizontalOverflow(page, 'Four tabs');
    expect(await splitWords(page)).toEqual([]);
  });
});

test('Appearance and names has no axe violations in each accent and in dark', async ({ page }) => {
  await openAppearance(page);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Dark' }).click();
  for (const a of ['Blue', 'Green', 'Ink', 'Red']) {
    await page.getByRole('radio', { name: a }).click();
    await expectNoAxeViolations(page);
  }
});

test('Appearance and names on a laptop @laptop', async ({ page }) => {
  await openAppearance(page);
  await expect(page.getByRole('button', { name: 'Help' })).toBeVisible();
  const col = await page.locator('.page-body').boundingBox();
  expect(col!.width).toBeLessThanOrEqual(721);
  await expectNoAxeViolations(page);
});
