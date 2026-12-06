import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  seedSession,
} from './helpers';

// The 18em rule (components.md > Reflow at large text, P1-ReflowStates): a line that pairs text
// with a control keeps one line while it is 18em wide, otherwise the control drops under the text.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;

async function addHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function deleteHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText('archived');
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('deleted');
}

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('the sync pill takes its own line under the label and Help, above the rule', async ({
    page,
  }) => {
    await page.goto('/settings');
    await largeText(page);
    const pill = page.getByTestId('sync-pill').filter({ visible: true });
    await expect(pill).toBeVisible();
    const label = await box(page.locator('.topbar .label'));
    const help = await box(page.locator('.topbar .help').last());
    const p = await box(pill);
    expect(p.y).toBeGreaterThanOrEqual(label.y + label.height - 1);
    expect(p.y).toBeGreaterThanOrEqual(help.y + help.height - 1);
    expect(p.height).toBeGreaterThanOrEqual(44);
    expect(p.x).toBeLessThanOrEqual(label.x + 1);
    const bar = await box(page.locator('.topbar'));
    expect(bar.y + bar.height).toBeGreaterThanOrEqual(p.y + p.height - 1);
    await expectNoHorizontalOverflow(page, 'top bar at 200%');
  });

  test('the delete toast puts Undo on its own line, right-aligned, whole', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await largeText(page);
    await deleteHabit(page, 'Meditate');
    const undo = toast(page).getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible();
    const t = await box(page.locator('.toast'));
    const line = await box(page.locator('.toast-line'));
    const u = await box(undo);
    expect(u.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
    expect(u.height).toBeGreaterThanOrEqual(44);
    expect(u.x + u.width).toBeGreaterThan(t.x + t.width - 24);
    expect(await undo.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(undo).toHaveText('Undo');
  });

  test('Recently deleted rows stack Restore under the name and meta', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await deleteHabit(page, 'Meditate');
    await page.goto('/settings/deleted');
    await largeText(page);
    const name = await box(page.locator('.deleted-name'));
    const sub = await box(page.locator('.deleted-sub'));
    const restore = await box(page.getByRole('button', { name: 'Restore' }));
    expect(restore.y).toBeGreaterThanOrEqual(sub.y + sub.height - 1);
    expect(Math.abs(restore.x - name.x)).toBeLessThanOrEqual(1);
    expect(restore.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByText('Meditate', { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'Recently deleted at 200%');
    await expectNoAxeViolations(page);
  });

  test('a banner with an action puts it under the text, right-aligned', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await page.getByRole('button', { name: /^Meditate,/ }).waitFor();
    await largeText(page);
    await page
      .getByRole('button', { name: /Sat 5 Dec|Fri 4 Dec/ })
      .first()
      .click();
    const banner = page.locator('.banner.past');
    await expect(banner).toBeVisible();
    const text = await box(banner.locator('> span'));
    const action = await box(banner.getByRole('button', { name: 'Back to today' }));
    expect(action.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
    const b = await box(banner);
    expect(action.x + action.width).toBeGreaterThan(b.x + b.width - 24);
  });
});

test.describe('on a phone at normal text', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('everything stays on one line', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    const label = await box(page.locator('.topbar .label'));
    const pill = await box(page.getByTestId('sync-pill').filter({ visible: true }));
    expect(Math.abs(pill.y + pill.height / 2 - (label.y + label.height / 2))).toBeLessThan(12);
    await deleteHabit(page, 'Meditate');
    const t = await box(page.locator('.toast'));
    const u = await box(toast(page).getByRole('button', { name: 'Undo' }));
    expect(u.y + u.height).toBeLessThanOrEqual(t.y + t.height);
    expect(u.y).toBeLessThan(t.y + 56);
  });

  test('the Recently deleted title is 40px', async ({ page }) => {
    await page.goto('/settings/deleted');
    const size = await page.locator('h1.display').evaluate((el) => getComputedStyle(el).fontSize);
    expect(size).toBe('40px');
  });
});

test('with every habit archived, All habits says so under an Active head with no count', async ({
  page,
}) => {
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: /Meditate/ }).click();
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText('archived');
  await page.goto('/habits');
  await expect(page.getByText('No active habits.')).toBeVisible();
  await expect(
    page.getByText('Add one with +, or open an archived habit to bring it back.'),
  ).toBeVisible();
  const head = page.locator('.section-head').filter({ hasText: 'Active' });
  await expect(head).toHaveText('Active');
  await expectNoAxeViolations(page);
});

test('Help sits at the same place on laptop All habits, Settings and Recently deleted @laptop', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'laptop', 'a laptop layout');
  const helpX = async (path: string) => {
    await page.goto(path);
    const help = page.locator('.head-right .help').filter({ visible: true }).first();
    await expect(help).toBeVisible();
    const b = await box(help);
    return Math.round(b.x + b.width);
  };
  const a = await helpX('/habits');
  expect(await helpX('/settings')).toBe(a);
  expect(await helpX('/settings/deleted')).toBe(a);
  const column = await page.locator('.page-body.list-column').boundingBox();
  expect(column!.width).toBeLessThanOrEqual(720);
});
