import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, FIXED_NOW, seedSession } from './helpers';

test.use({ timezoneId: 'Africa/Accra', serviceWorkers: 'block' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

const broken = async (page: Page, file: RegExp) => {
  const state = { down: true };
  await page.route(file, (route) => (state.down ? route.abort('failed') : route.continue()));
  return state;
};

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
    await expect(h1(page, 'Settings')).toBeVisible();
    await page.evaluate(() => ((window as unknown as { keepSignIn: boolean }).keepSignIn = false));
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(h1(page, 'Habits that move your goals.')).toBeVisible();
  });
});

test.describe('the sync engine cannot load', () => {
  test('Today says changes are not syncing, the pill says saved here, Try again recovers', async ({
    page,
  }) => {
    const boot = await broken(page, /\/assets\/boot-[^/]+\.js(\?.*)?$/);
    const engine = await broken(page, /\/assets\/engine-[^/]+\.js(\?.*)?$/);
    await page.goto('/');
    const banner = page.locator('.banner').filter({
      hasText: 'Changes aren’t syncing. They’re saved on this device.',
    });
    await expect(banner).toBeVisible();
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toContainText(
      /Saved on this (phone|device)/,
    );
    await banner.getByRole('button', { name: 'Try again' }).click();
    await expect(banner).toBeVisible();
    boot.down = false;
    engine.down = false;
    await banner.getByRole('button', { name: 'Try again' }).click();
    await expect(banner).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'today');
  });
});
