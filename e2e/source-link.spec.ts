import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  seedSession,
} from './helpers';

// #246/#247: the AGPL source link on Settings and Sign in, and the Help answer behind both.

const REPO = 'https://github.com/dansarpong/grithouse';
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function expectSourceLink(link: Locator) {
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', REPO);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener');
  await expect(link).toHaveAccessibleName('Source code on GitHub (opens in a new tab)');
  await expect(link).toHaveCSS('text-decoration-line', 'underline');
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(link.locator('svg')).toHaveCount(0);
}

test.describe('Settings', () => {
  test.beforeEach(async ({ page }) => {
    await page.clock.setFixedTime(FIXED_NOW);
    await seedSession(page);
  });

  test('the foot has the privacy line, the version and the source link @laptop', async ({
    page,
  }) => {
    await page.goto('/settings');
    const privacy = page.getByText('No ads, no trackers, data never sold.', { exact: true });
    await expect(privacy).toBeVisible();
    const version = page.getByText('Version 0.6 · AGPL-3.0', { exact: true });
    await expect(version).toBeVisible();
    await expect(page.getByText(/GritHouse 0\.6/)).toHaveCount(0);
    const link = page.getByRole('link', { name: /Source code on GitHub/ });
    await expectSourceLink(link);
    const p = (await privacy.boundingBox())!;
    const v = (await version.boundingBox())!;
    expect(v.x).toBeCloseTo(p.x, 0);
    expect(v.y - (p.y + p.height)).toBeCloseTo(12, 0);
    expect((await link.boundingBox())!.x).toBeCloseTo(p.x, 0);
    await expectNoAxeViolations(page);
  });

  test('Help ends with the open source answer @laptop', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Settings' });
    await expect(help.locator('dt').last()).toHaveText('Is GritHouse open source?');
    await expect(help.locator('dd').last()).toHaveText(
      'Yes, under the AGPL-3.0 license. The code is on GitHub: github.com/dansarpong/grithouse.',
    );
  });

  test.describe('at 320px with 200% text', () => {
    test.use({ viewport: { width: 320, height: 700 } });
    test('the foot reflows without overflow', async ({ page }) => {
      await page.goto('/settings');
      await largeText(page);
      await expectSourceLink(page.getByRole('link', { name: /Source code on GitHub/ }));
      await expectNoHorizontalOverflow(page, 'Settings');
      await expectNoAxeViolations(page);
    });
  });
});

test.describe('signed out', () => {
  test('Sign in ends with the version and the source link under the privacy line @laptop', async ({
    page,
  }) => {
    await page.goto('/');
    const privacy = page.getByText('No ads, no trackers. Your data is never sold.');
    await expect(privacy).toBeVisible();
    const version = page.getByText('Version 0.6 · AGPL-3.0', { exact: true });
    await expect(version).toBeVisible();
    const link = page.getByRole('link', { name: /Source code on GitHub/ });
    await expectSourceLink(link);
    const p = (await privacy.boundingBox())!;
    const v = (await version.boundingBox())!;
    const l = (await link.boundingBox())!;
    expect(v.x).toBeCloseTo(p.x, 0);
    expect(v.y - (p.y + p.height)).toBeCloseTo(12, 0);
    expect(l.y).toBeGreaterThan(v.y);
    await expectNoAxeViolations(page);
  });

  test('Help ends with the open source answer, Check your email has none', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Help · Sign in' });
    await expect(dialog.locator('dt').last()).toHaveText('Is GritHouse open source?');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('Check your email has no source link and its Help no open source answer', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Source code/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('dt').first()).toBeVisible();
    await expect(dialog.getByText('Is GritHouse open source?')).toHaveCount(0);
  });

  test.describe('at 320px with 200% text', () => {
    test.use({ viewport: { width: 320, height: 700 } });
    test('Sign in reflows without overflow', async ({ page }) => {
      await page.goto('/');
      await largeText(page);
      await expectSourceLink(page.getByRole('link', { name: /Source code on GitHub/ }));
      await expectNoHorizontalOverflow(page, 'Sign in');
      await expectNoAxeViolations(page);
    });
  });
});
