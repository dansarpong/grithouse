import { expect, test, type Page } from '@playwright/test';
import {
  expectNoHorizontalOverflow,
  expectToastAccessible,
  FIXED_NOW,
  seedSession,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra', serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

const broken = async (page: Page, file: RegExp) => {
  const state = { down: true, hits: 0 };
  await page.route(file, (route) => {
    if (!state.down) return route.continue();
    state.hits += 1;
    return route.abort('failed');
  });
  return state;
};

test('a settled success toast passes axe', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Export ready');
  await expectToastAccessible(page);
});

test.describe('sign out', () => {
  test('still signs out when the auth client file cannot load', async ({ page }) => {
    await broken(page, /\/assets\/supabase-[^/]+\.js(\?.*)?$/);
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Habits that move your goals.')).toBeVisible();
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).filter((k) => /^sb-.*-auth-token$/.test(k)),
      ),
    ).toEqual([]);
  });

  test('a browser that keeps the sign-in says so and the next tap tries again', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const remove = Storage.prototype.removeItem;
      (window as unknown as { keepSignIn: boolean }).keepSignIn = true;
      Storage.prototype.removeItem = function (key: string) {
        if (
          (window as unknown as { keepSignIn: boolean }).keepSignIn &&
          /^sb-.*-auth-token$/.test(key)
        )
          return;
        remove.call(this, key);
      };
    });
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign out' }).click();
    const toast = page.getByRole('alert').filter({ hasText: 'Couldn’t sign you out' });
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('This browser kept your sign-in. Try Sign out again.');
    await expectToastAccessible(page);
    await expect(h1(page, 'Settings')).toBeVisible();
    await page.evaluate(() => ((window as unknown as { keepSignIn: boolean }).keepSignIn = false));
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Habits that move your goals.')).toBeVisible();
  });
});

const storeHabit = async (page: Page) => {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill('Walk');
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
};

test.describe('the sync engine cannot load', () => {
  test('a new device with nothing stored shows one message and Try again, no banner (#240)', async ({
    page,
  }) => {
    const engine = await broken(page, /\/assets\/engine-[^/]+\.js(\?.*)?$/);
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Getting your habits from your account…' }),
    ).toBeVisible();
    await expect(page.getByText('Syncing couldn’t start on this device.')).toBeVisible();
    await expect(
      page.locator('.banner').filter({ hasText: 'Changes aren’t syncing.' }),
    ).toHaveCount(0);
    engine.down = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Syncing couldn’t start on this device.')).toHaveCount(0);
  });

  test('Today says changes are not syncing, the pill says saved here, Try again recovers', async ({
    page,
  }) => {
    const boot = await broken(page, /\/assets\/boot-[^/]+\.js(\?.*)?$/);
    const engine = await broken(page, /\/assets\/engine-[^/]+\.js(\?.*)?$/);
    await storeHabit(page);
    const banner = page.locator('.banner').filter({
      hasText: 'Changes aren’t syncing. They’re saved on this device.',
    });
    await expect(banner).toBeVisible();
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toContainText(
      /Saved on this (phone|device)/,
    );
    const tried = boot.hits;
    await banner.getByRole('button', { name: 'Try again' }).click();
    await expect.poll(() => boot.hits).toBeGreaterThan(tried);
    await page.waitForTimeout(300);
    await expect(banner).toBeVisible();
    boot.down = false;
    engine.down = false;
    await banner.getByRole('button', { name: 'Try again' }).click();
    await expect(banner).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'today');
  });

  test('a file the engine itself needs failing leaves the same banner and Try again', async ({
    page,
  }) => {
    const engine = await broken(page, /\/assets\/engine-[^/]+\.js(\?.*)?$/);
    await storeHabit(page);
    const banner = page.locator('.banner').filter({ hasText: 'Changes aren’t syncing.' });
    await expect(banner).toBeVisible();
    engine.down = false;
    await banner.getByRole('button', { name: 'Try again' }).click();
    await expect(banner).toHaveCount(0);
  });

  test('never reloads the page by itself', async ({ page }) => {
    await broken(page, /\/assets\/boot-[^/]+\.js(\?.*)?$/);
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.goto('/');
    await expect(page.getByText('Syncing couldn’t start on this device.')).toBeVisible();
    await page.waitForTimeout(1500);
    expect(navigations).toBe(1);
  });

  test('signing out while the engine files load never starts an engine', async ({ page }) => {
    await page.route(/\/assets\/engine-[^/]+\.js(\?.*)?$/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      await route.continue();
    });
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Habits that move your goals.')).toBeVisible();
    await page.waitForTimeout(3500);
    const held = await page.evaluate(async () =>
      ((await navigator.locks.query()).held ?? []).map((l) => l.name),
    );
    expect(held.filter((n) => n?.startsWith('grithouse-sync-'))).toEqual([]);
    await expect(
      page.locator('.banner').filter({ hasText: 'Changes aren’t syncing.' }),
    ).toHaveCount(0);
  });
});
