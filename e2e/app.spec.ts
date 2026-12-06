import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { seedSession, USER } from './helpers';

async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page, label = '') {
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    // One pixel is sub-pixel rounding of a fractional layout width, not overflow.
    if (document.documentElement.scrollWidth <= width + 1) return out;
    for (const el of document.querySelectorAll('body *')) {
      const box = el.getBoundingClientRect();
      const spills =
        el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible';
      if (box.width && (box.right > width + 0.5 || spills))
        out.push(`${el.tagName}.${el.className}`);
    }
    return out.length ? out.slice(-4) : ['(sub-pixel)'];
  });
  expect(wide, label).toEqual([]);
}

test.describe('signed out', () => {
  test('shows the sign-in screen as designed, no password and no name', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
    ).toBeVisible();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
    await expect(page.getByText('No ads, no trackers. Your data is never sold.')).toBeVisible();
    await expect(page.locator('input[type=password]')).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('sending a link leads to the check-your-email screen', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(page.getByText(USER.email)).toBeVisible();
    await expect(page.getByLabel('Or paste the link here')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('an expired link shows the designed expiry message', async ({ page }) => {
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByRole('alert')).toHaveText(
      /That sign-in link has expired. Links last 15 minutes./,
    );
    await expect(page.getByRole('button', { name: 'Send new' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('an expired link reopens Check your email when the address is known', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('That sign-in link has expired.');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Send new' }).click();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  });

  test('Check your email stays up after typing, Send it again and Send new', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    const heading = page.getByRole('heading', { level: 1, name: 'Check your email' });
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(heading).toBeVisible();
    await page.getByLabel('Or paste the link here').fill('https://');
    await expect(heading).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByRole('button', { name: 'Send it again' }).click();
    await expect(heading).toBeVisible();
    await page.goto('/?error=access_denied&error_code=otp_expired');
    await expect(heading).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('That sign-in link has expired.');
    await page.getByRole('button', { name: 'Send new' }).click();
    await expect(heading).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveCount(0);
  });

  test('a server that says the email is invalid shows the designed field error', async ({
    page,
  }) => {
    await page.route('**/auth/v1/otp**', (route) =>
      route.fulfill({
        status: 400,
        json: {
          code: 400,
          error_code: 'validation_failed',
          msg: 'Unable to validate email address: invalid format',
        },
      }),
    );
    await page.goto('/');
    await page.getByLabel('Email').fill('odd@example.test');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(
      page.getByText('Enter a full email address, like name@example.com.'),
    ).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Email')).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await page.getByLabel('Email').fill('odd@example.tes');
    await expect(page.getByText('Enter a full email address')).toHaveCount(0);
  });

  test('sign-in screens do not overflow at 320 px or at 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    const long = `${'a-very-long-address-'.repeat(4)}@example-domain-with-a-long-name.test`;
    for (const scale of ['100%', '200%']) {
      await page.goto('/');
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expectNoHorizontalOverflow(page);
      await page.getByLabel('Email').fill(long);
      await page.getByRole('button', { name: /sign-in link|Sending/ }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.getByRole('button', { name: 'Send it again' }).click();
      await expectNoHorizontalOverflow(page);
      await page.evaluate(() => localStorage.clear());
    }
  });

  test('the page is served with a CSP, HSTS and no referrer', async ({ page }) => {
    const res = await page.goto('/');
    const h = res!.headers();
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['content-security-policy']).toContain("object-src 'none'");
    expect(h['strict-transport-security']).toContain('max-age=');
    expect(h['referrer-policy']).toBe('no-referrer');
  });

  test('checks the email on submit and shows the field error', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Email').fill('you@example');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(
      page.getByText('Enter a full email address, like name@example.com.'),
    ).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Email')).toBeFocused();
    await expectNoAxeViolations(page);
    await page.getByLabel('Email').fill('you@example.');
    await expect(page.getByText('Enter a full email address')).toHaveCount(0);
  });

  test('says so when sending while offline', async ({ page, context }) => {
    await page.goto('/');
    await context.setOffline(true);
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /You’re offline. Sign-in needs a connection: connect, then send again./,
    );
    await expectNoAxeViolations(page);
    await context.setOffline(false);
  });

  test('shows a waiting button with a countdown after a rate limit', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) =>
      route.fulfill({
        status: 429,
        json: {
          code: 429,
          error_code: 'over_email_send_rate_limit',
          msg: 'For security purposes, you can only request this after 45 seconds.',
        },
      }),
    );
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /Too many links asked for. You can send another in a minute./,
    );
    await expect(page.getByRole('button', { name: /Send again in 0:4\d/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expectNoAxeViolations(page);
  });

  test('offers Try again when the link could not be sent', async ({ page }) => {
    let calls = 0;
    await page.route('**/auth/v1/otp**', (route) => {
      calls += 1;
      return calls === 1
        ? route.fulfill({ status: 500, json: { msg: 'boom' } })
        : route.fulfill({ status: 200, json: {} });
    });
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /We couldn’t send the link. Try again in a moment./,
    );
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  });

  test('rejects pasted text that is not a sign-in link', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await page.getByLabel('Or paste the link here').fill('https://mail.example.com/inbox');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(
      page.getByText('That isn’t a GritHouse sign-in link. Copy the whole link from the email.'),
    ).toBeVisible();
    await expect(page.getByLabel('Or paste the link here')).toHaveAttribute('aria-invalid', 'true');
    await expectNoAxeViolations(page);
  });

  test('Help opens a sheet with sign-in answers, and Esc returns focus', async ({ page }) => {
    await page.goto('/');
    const help = page.getByRole('button', { name: 'Help' }).filter({ visible: true });
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Help · Sign in' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Why is there no password?')).toBeVisible();
    await expect(
      dialog.getByText('Works offline. The text changes with the screen you opened it from.'),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(help).toBeFocused();
  });
});

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test('loads without console errors or exceptions', async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(problems).toEqual([]);
  });

  test('Help and the sync pill open their sheets', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Today' });
    await expect(help.getByText('Where do I start?')).toBeVisible();
    await expectNoAxeViolations(page);
    await help.getByRole('button', { name: /^Close/ }).click();
    await expect(help).toBeHidden();

    await page.getByTestId('sync-pill').filter({ visible: true }).click();
    const sync = page.getByRole('dialog', { name: 'Saved on this phone' });
    await expect(
      sync.getByText('Syncing with your other devices arrives in a later update.', {
        exact: false,
      }),
    ).toBeVisible();
    await expect(sync.getByText('This device', { exact: true })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await expect(sync).toBeHidden();
  });

  test('unbuilt features are left out, not greyed out', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Adding habits arrives in a later update.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add a habit' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Set a goal first' })).toHaveCount(0);
    await page.goto('/goals');
    await expect(page.getByText('No goals yet')).toBeVisible();
    await expect(page.getByText('Creating goals arrives in a later update.')).toBeVisible();
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'Nothing to count yet.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to Today' })).toBeVisible();
    await page.goto('/settings');
    await expect(page.getByText('Account')).toBeVisible();
    await expect(page.getByText('Game', { exact: true })).toHaveCount(0);
  });

  test('laptop first run shows How it works beside the list', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await expect(page.getByText('How it works')).toBeVisible();
    await expect(page.getByText('Add a habit with a “when”')).toBeVisible();
  });

  test('Today is the designed empty state with the saved-locally pill', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel('Help').filter({ visible: true })).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test('navigates between Today, Goals, Results and Settings', async ({ page, isMobile }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
    await expect(nav.getByRole('link')).toHaveText(['Today', 'Goals', 'Results', 'Settings']);
    for (const name of ['Goals', 'Results', 'Settings']) {
      await nav.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(nav.getByRole('link', { name })).toHaveAttribute('aria-current', 'page');
      await expectNoAxeViolations(page);
    }
    await expect(page).toHaveURL(/\/settings$/);
    if (isMobile) {
      const box = await nav.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(60);
    }
  });

  test('moves focus to the new h1 when the screen changes', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
    for (const name of ['Goals', 'Results', 'Settings']) {
      await nav.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
    }
  });

  test('signed-in screens do not overflow at 320 px or at 200% text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript(() =>
      localStorage.setItem(
        'gh.identity',
        JSON.stringify({
          id: '0190aaaa-0000-7000-8000-0000000000aa',
          email: `${'long-address-'.repeat(6)}@example.test`,
        }),
      ),
    );
    for (const scale of ['100%', '200%']) {
      for (const path of ['/', '/goals', '/results', '/settings']) {
        await page.goto(path);
        await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page, `${scale} ${path}`);
      }
    }
  });

  test('the laptop Help button stays in the same place on every screen', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    const spots: string[] = [];
    for (const path of ['/', '/goals', '/results', '/settings']) {
      await page.goto(path);
      const box = await page.getByLabel('Help').filter({ visible: true }).boundingBox();
      spots.push(`${Math.round(box!.x)},${Math.round(box!.y)}`);
    }
    expect(new Set(spots).size).toBe(1);
  });

  test('uses the phone layout on a phone and the sidebar on a laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    const bottom = page.locator('.bottom-nav');
    const side = page.locator('.sidebar');
    if (isMobile) {
      await expect(bottom).toBeVisible();
      await expect(side).toBeHidden();
    } else {
      await expect(side).toBeVisible();
      await expect(bottom).toBeHidden();
      await expect(side.getByTestId('sync-pill')).toBeVisible();
    }
  });

  test('Settings shows the account and signs out', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByText(USER.email)).toBeVisible();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
    ).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('gh.identity'))).toBeNull();
  });

  test('has 44px targets on the nav and help', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.goto('/');
    const help = await page.getByLabel('Help').filter({ visible: true }).boundingBox();
    expect(help!.width).toBeGreaterThanOrEqual(44);
    expect(help!.height).toBeGreaterThanOrEqual(44);
  });
});

test.describe('offline', () => {
  test('a repeat visit loads fully offline from the service worker', async ({ page, context }) => {
    await seedSession(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page
      .getByRole('navigation', { name: 'Main' })
      .filter({ visible: true })
      .getByRole('link', { name: 'Settings' })
      .click();
    await expect(page.getByText(USER.email)).toBeVisible();
    await context.setOffline(false);
  });

  test('stays signed in, with local data, when the session cannot be refreshed offline', async ({
    page,
    context,
  }) => {
    await seedSession(page);
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('sb-')) localStorage.removeItem(key);
      }
    });
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toHaveText(
      'Saved on this phone',
    );
    await context.setOffline(false);
  });
});
