import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, expectNoHorizontalOverflow, openLow, seedSession } from './helpers';

const SETTINGS = /\/assets\/Settings-[^/]+\.js$/;
const SIGN_IN = /\/assets\/SignIn-[^/]+\.js$/;
const HELP = /\/assets\/HelpSheet-[^/?]+\.js(\?.*)?$/;

const broken = async (page: Page, file: RegExp) => {
  const state = { down: true };
  await page.route(file, (route) => (state.down ? route.abort('failed') : route.continue()));
  return state;
};
const goOffline = (page: Page) =>
  page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false }));

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

test.describe('a screen that cannot load', () => {
  test.use({ serviceWorkers: 'block' });

  test('signed in, online: the page says so, offers Try again and Go to Today', async ({
    page,
  }) => {
    await seedSession(page);
    await broken(page, SETTINGS);
    await page.goto('/settings');
    await expect(h1(page, 'This screen couldn’t load.')).toBeFocused();
    await expect(page).toHaveTitle('Couldn’t load · GritHouse');
    await expect(
      page.getByText('Something went wrong while downloading it. Try again in a moment.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByText('Nothing you’ve logged is affected.')).toBeVisible();
    await expect(page.getByRole('navigation')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Help' })).toHaveCount(0);
    const centred = await page.getByRole('button', { name: 'Try again' }).evaluate((b) => {
      const box = b.getBoundingClientRect();
      const label = b.querySelector('span')!.getBoundingClientRect();
      return Math.abs(label.left + label.width / 2 - (box.left + box.width / 2));
    });
    expect(centred).toBeLessThan(2);
    expect(
      await h1(page, 'This screen couldn’t load.').evaluate((e) => getComputedStyle(e).fontWeight),
    ).toBe('800');
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Go to Today' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(h1(page, 'Today')).toBeVisible();
  });

  test('signed in, offline: the offline copy, with no reload', async ({ page }) => {
    await seedSession(page);
    await goOffline(page);
    await broken(page, SETTINGS);
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.goto('/settings');
    await expect(h1(page, 'This screen isn’t on this device yet.')).toBeFocused();
    await expect(
      page.getByText(
        'GritHouse saves each screen for offline use after it first downloads, and this one hasn’t yet. Connect to the internet, then try again.',
      ),
    ).toBeVisible();
    expect(navigations).toBe(1);
    await expectNoAxeViolations(page);
  });

  test('signed out: Try again only', async ({ page }) => {
    await seedSession(page, { withSession: false });
    await broken(page, SIGN_IN);
    await page.goto('/');
    await expect(h1(page, 'This screen couldn’t load.')).toBeFocused();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to Today' })).toHaveCount(0);
    await expect(page.getByText('Nothing you’ve logged is affected.')).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('Try again reloads the same address, and a permanent failure never loops', async ({
    page,
  }) => {
    await seedSession(page);
    const file = await broken(page, SETTINGS);
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.goto('/settings');
    await expect(h1(page, 'This screen couldn’t load.')).toBeVisible();
    await page.waitForTimeout(3000);
    expect(navigations).toBeLessThanOrEqual(2);
    file.down = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(h1(page, 'Settings')).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/settings');
  });

  test('a Help sheet opens with an alert and a focused Try again that retries in place', async ({
    page,
  }) => {
    await seedSession(page);
    const file = await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Half typed');
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Help · New habit' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('alert')).toContainText('This couldn’t load.');
    await expect(dialog.getByRole('button', { name: 'Try again' })).toBeFocused();
    await expectNoAxeViolations(page);
    file.down = false;
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByText('Why does it ask')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Trying again…' })).toHaveCount(0);
    expect(navigations).toBe(0);
    await expect(page.getByLabel('Name')).toHaveValue('Half typed');
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a second failure offers Reload page and Close, and warns about typed input', async ({
    page,
  }) => {
    await seedSession(page);
    await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Evening walk');
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Help · New habit' });
    await dialog.getByRole('button', { name: 'Try again' }).click();
    const alert = dialog.getByRole('alert');
    await expect(alert).toContainText('This still couldn’t load.');
    await expect(alert).toContainText(
      'Reloading the page usually fixes it, but what you’ve typed on this screen will be cleared.',
    );
    await expect(dialog.getByRole('button', { name: 'Reload page' })).toBeFocused();
    await expectNoAxeViolations(page);
    await dialog.getByRole('button', { name: 'Close', exact: true }).last().click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByLabel('Name')).toHaveValue('Evening walk');
    expect(navigations).toBe(0);
  });

  test('a second failure with nothing typed leaves out the warning', async ({ page }) => {
    await seedSession(page);
    await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Help · New habit' });
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Reloading the page usually fixes it.');
    await expect(dialog.getByRole('alert')).not.toContainText('cleared');
    await dialog.getByRole('button', { name: 'Reload page' }).click();
    await page.waitForLoadState();
  });

  test('a schedule-only edit still warns that a reload clears the form', async ({ page }) => {
    await seedSession(page);
    await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Help · New habit' });
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByRole('alert')).toContainText('will be cleared');
  });

  test('a tick on Today is not unsaved input', async ({ page }) => {
    await seedSession(page);
    await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Stretch');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await page.getByRole('button', { name: /^Stretch,/ }).click();
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Reloading the page usually fixes it.');
    await expect(dialog.getByRole('alert')).not.toContainText('cleared');
  });

  test('the sheet’s Reload page leaves the guard alone, so another screen still reloads once', async ({
    page,
  }) => {
    await seedSession(page);
    await broken(page, HELP);
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await dialog.getByRole('button', { name: 'Reload page' }).click();
    await expect(h1(page, 'Today')).toBeVisible();
    let hits = 0;
    await page.route(/\/assets\/Results-[^/]+\.js$/, (route) => {
      hits += 1;
      return hits === 1 ? route.abort('failed') : route.continue();
    });
    await openLow(page, 'Results');
    await expect(h1(page, 'Results')).toBeVisible();
    expect(hits).toBe(2);
  });

  test('a Sign in the app filled in itself does not warn', async ({ page }) => {
    await seedSession(page, { withSession: false });
    await page.addInitScript(() => {
      localStorage.setItem('gh.pending-email', 'me@example.test');
      localStorage.setItem('gh.pending-sent-at', String(Date.now() - 20 * 60_000));
    });
    await broken(page, HELP);
    await page.goto('/');
    await expect(page.getByLabel('Email')).toHaveValue('me@example.test');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByRole('alert')).toContainText('Reloading the page usually fixes it.');
    await expect(dialog.getByRole('alert')).not.toContainText('cleared');
  });

  test('after Try again recovers a screen, another screen that fails once still reloads once', async ({
    page,
  }) => {
    await seedSession(page);
    const file = await broken(page, SETTINGS);
    await page.goto('/settings');
    await expect(h1(page, 'This screen couldn’t load.')).toBeVisible();
    file.down = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(h1(page, 'Settings')).toBeVisible();
    let hits = 0;
    await page.route(/\/assets\/Results-[^/]+\.js$/, (route) => {
      hits += 1;
      return hits === 1 ? route.abort('failed') : route.continue();
    });
    await openLow(page, 'Results');
    await expect(h1(page, 'Results')).toBeVisible();
    expect(hits).toBe(2);
  });

  test('the sheet says so offline', async ({ page }) => {
    await seedSession(page);
    await goOffline(page);
    await broken(page, HELP);
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const alert = page.getByRole('dialog').getByRole('alert');
    await expect(alert).toContainText('This isn’t on this device yet.');
    await expect(alert).toContainText('Connect to the internet, then try again.');
    await page.getByRole('dialog').getByRole('button', { name: 'Try again' }).click();
    await expect(alert).toContainText('This isn’t on this device yet.');
    await expect(page.getByRole('dialog').getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('Back from a failed screen shows the page before it', async ({ page }) => {
    await seedSession(page);
    await broken(page, SETTINGS);
    await page.goto('/');
    await expect(h1(page, 'Today')).toBeVisible();
    await page.getByRole('link', { name: 'More' }).filter({ visible: true }).click();
    await expect(h1(page, 'More')).toBeVisible();
    await page.getByRole('link', { name: /Game, data and account/ }).click();
    await expect(h1(page, 'This screen couldn’t load.')).toBeVisible();
    await page.goBack();
    await expect(h1(page, 'More')).toBeVisible();
  });

  test('a screen preloaded in the background that is missing never reloads over typed input', async ({
    page,
  }) => {
    await seedSession(page);
    let hits = 0;
    await page.route(/\/assets\/Results-[^/]+\.js$/, (route) => {
      hits += 1;
      return route.fulfill({ status: 404, body: 'gone' });
    });
    await page.goto('/habits/new');
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.getByLabel('Name').pressSequentially('Morning run');
    await page.waitForTimeout(2000);
    expect(hits).toBeGreaterThanOrEqual(1);
    expect(navigations).toBe(0);
    await expect(page.getByLabel('Name')).toHaveValue('Morning run');
  });

  test('a reopened Check your email whose file fails slowly reloads once, not for ever', async ({
    page,
  }) => {
    await seedSession(page, { withSession: false });
    await page.addInitScript(() => {
      localStorage.setItem('gh.pending-email', 'me@example.test');
      localStorage.setItem('gh.pending-sent-at', String(Date.now() - 60_000));
    });
    await page.route(/\/assets\/CheckEmail-[^/]+\.js$/, async (route) => {
      await new Promise((r) => setTimeout(r, 300));
      await route.abort('failed');
    });
    let navigations = 0;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) navigations += 1;
    });
    await page.goto('/');
    await expect(h1(page, 'This screen couldn’t load.')).toBeVisible();
    await page.waitForTimeout(3000);
    expect(navigations).toBeLessThanOrEqual(2);
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to Today' })).toHaveCount(0);
  });

  test.describe('at 320px with 200% text', () => {
    test.use({ viewport: { width: 320, height: 700 } });
    test('nothing runs off the page and the buttons stack', async ({ page }) => {
      await seedSession(page);
      await broken(page, SETTINGS);
      await page.goto('/settings');
      await expect(h1(page, 'This screen couldn’t load.')).toBeVisible();
      await page.addStyleTag({ content: 'html { font-size: 200%; }' });
      await expectNoHorizontalOverflow(page, 'load failed');
      const a = (await page.getByRole('button', { name: 'Try again' }).boundingBox())!;
      const b = (await page.getByRole('link', { name: 'Go to Today' }).boundingBox())!;
      expect(b.y).toBeGreaterThan(a.y + a.height - 1);
      expect(a.x + a.width).toBeLessThanOrEqual(320);
    });
  });

  test('the laptop layout follows L1-ScreenLoad @laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'a laptop layout');
    await seedSession(page);
    await broken(page, SETTINGS);
    await page.goto('/settings');
    const title = h1(page, 'This screen couldn’t load.');
    await expect(title).toBeVisible();
    const g = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const buttons = [...document.querySelectorAll('.lf-actions .btn')].map((e) =>
        e.getBoundingClientRect(),
      );
      return {
        head: r('.lf-head').height,
        h1: getComputedStyle(document.querySelector('h1')!).fontSize,
        bodyWidth: r('.lf-body').width,
        left: r('.lf-body').left,
        buttons: buttons.map((b) => ({ x: b.x, y: b.y, w: b.width })),
      };
    });
    expect(g.head).toBeGreaterThanOrEqual(64);
    expect(g.h1).toBe('40px');
    expect(g.left).toBe(0);
    expect(g.bodyWidth).toBeLessThanOrEqual(640);
    expect(Math.abs(g.buttons[0]!.y - g.buttons[1]!.y)).toBeLessThan(8);
    expect(g.buttons[1]!.x).toBeGreaterThan(g.buttons[0]!.x + g.buttons[0]!.w);
    expect(g.buttons[0]!.w).toBeLessThan(300);
    await expectNoAxeViolations(page);
  });
});
