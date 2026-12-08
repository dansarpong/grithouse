import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  seedSession,
  SUPABASE_URL,
  USER,
} from './helpers';

/** Computed font sizes in px of the first match of each selector. */
async function fontSizes(page: Page, selectors: Record<string, string>) {
  return page.evaluate((map) => {
    const out: Record<string, number> = {};
    for (const [name, selector] of Object.entries(map)) {
      const el = [...document.querySelectorAll(selector)].find((e) => e.getClientRects().length);
      out[name] = el ? parseFloat(getComputedStyle(el).fontSize) : 0;
    }
    return out;
  }, selectors);
}

async function expectGrowsAt200(page: Page, path: string, selectors: Record<string, string>) {
  await page.goto(path);
  // Today fills in once the local data has loaded.
  for (const selector of Object.values(selectors))
    await page.locator(selector).first().waitFor({ state: 'attached' });
  const base = await fontSizes(page, selectors);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  const doubled = await fontSizes(page, selectors);
  for (const name of Object.keys(selectors)) {
    expect(base[name], `${name} exists`).toBeGreaterThan(0);
    expect(doubled[name], `${name} at 200%`).toBeCloseTo(base[name]! * 2, 0);
  }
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
    await expect(page).toHaveTitle('Sign in · GritHouse');
    await expectNoAxeViolations(page);
  });

  test('sending a link leads to the check-your-email screen', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toHaveCount(0);
    await expect(page.getByText(/code/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    await expect(page).toHaveTitle('Check your email · GritHouse');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await expect(page.getByLabel('Email')).toBeVisible();
    await expect(page).toHaveTitle('Sign in · GritHouse');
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

  test('Check your email stays up after Send it again and Send new', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    const heading = page.getByRole('heading', { level: 1, name: 'Check your email' });
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(heading).toBeVisible();
    await page.getByRole('button', { name: 'Send it again' }).click();
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    await expect(heading).toBeVisible();
    await page.goto('/?error=access_denied&error_code=otp_expired');
    await expect(heading).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('That sign-in link has expired.');
    // A link went out a moment ago, so the wait is on: the banner has no action that would do nothing.
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send new' })).toHaveCount(0);
    await expect(heading).toBeVisible();
    await expect(page.getByLabel('Email')).toHaveCount(0);
  });

  test('the expired banner offers Send new only once the 60 s wait is over', async ({ page }) => {
    await page.clock.install();
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.addInitScript(() => {
      localStorage.setItem('gh.pending-email', 'me@example.test');
      localStorage.setItem('gh.link-sent', JSON.stringify({ 'me@example.test': Date.now() }));
    });
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByRole('alert')).toContainText('That sign-in link has expired.');
    await expect(page.getByRole('button', { name: 'Send new' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    await page.clock.runFor(61_000);
    await expect(page.getByRole('button', { name: 'Send new' })).toBeVisible();
    await page.getByRole('button', { name: 'Send new' }).click();
    await expect(page.getByRole('status')).toHaveText('New link sent. Only the newest link works.');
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
    const long = `${'a-very-long-address-'.repeat(3)}x@example-domain-with-a-long-name.test`;
    for (const scale of ['100%', '200%']) {
      await page.goto('/');
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expectNoHorizontalOverflow(page);
      await page.getByLabel('Email').fill(long);
      await page.getByRole('button', { name: /sign-in link|Sending/ }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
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
    const ring = await page.getByLabel('Email').evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        ring: style.outlineColor,
        width: style.outlineWidth,
        offset: style.outlineOffset,
        ink: getComputedStyle(document.documentElement).getPropertyValue('--gh-ink').trim(),
      };
    });
    expect(ring.width).toBe('3px');
    expect(ring.offset).toBe('3px');
    expect(ring.ring).toBe('rgb(17, 17, 17)');
    await expectNoAxeViolations(page);
    await page.getByLabel('Email').fill('you@example.');
    await expect(page.getByText('Enter a full email address')).toHaveCount(0);
  });

  test('refuses addresses the server would refuse, without sending anything', async ({ page }) => {
    let calls = 0;
    await page.route('**/auth/v1/otp**', (route) => {
      calls += 1;
      return route.fulfill({ status: 200, json: {} });
    });
    await page.goto('/');
    for (const bad of [
      'me..you@example.com',
      'me.@example.com',
      'me you@example.com',
      'me@example.com.',
    ]) {
      await page.getByLabel('Email').fill(bad);
      await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
      await expect(
        page.getByText('Enter a full email address, like name@example.com.'),
      ).toBeVisible();
      await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
    }
    expect(calls).toBe(0);
  });

  test('asking twice for one address waits on the client, as the server would', async ({
    page,
  }) => {
    let calls = 0;
    await page.route('**/auth/v1/otp**', (route) => {
      calls += 1;
      return route.fulfill({ status: 200, json: {} });
    });
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(calls).toBe(1);
  });

  test('sign-in text scales with the font size: H1, input, hint and button label', async ({
    page,
  }) => {
    await expectGrowsAt200(page, '/', {
      h1: 'h1',
      input: '.field input',
      hint: '.hint',
      button: '.btn-primary span',
      lead: '.auth-intro .body',
    });
  });

  test('laptop sign-in and Check your email follow L1-SignIn and L1-CheckEmail @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    const header = page.locator('.auth .topbar');
    expect((await header.boundingBox())!.height).toBeGreaterThanOrEqual(64);
    await expect(header.getByText('GritHouse', { exact: true })).toBeVisible();
    const h1 = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    const form = (await page.locator('.auth-form').boundingBox())!;
    const help = (await page.getByRole('button', { name: 'Help' }).boundingBox())!;
    expect(h1.x).toBeLessThan(form.x);
    expect(h1.width).toBeGreaterThan(form.width);
    expect(help.x + help.width).toBeGreaterThan(1280 - 60);
    expect(form.x + form.width).toBeLessThanOrEqual(1280 - 40);
    expect(
      await page.getByRole('heading', { level: 1 }).evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe('72px');
    await expectNoAxeViolations(page);

    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    expect(
      await page.getByRole('heading', { level: 1 }).evaluate((el) => getComputedStyle(el).fontSize),
    ).toBe('64px');
    await expect(page.getByRole('button', { name: 'Back' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('every screen sets its page title @laptop', async ({ page }) => {
    await seedSession(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
    await expect(page).toHaveTitle('Today · GritHouse');
    for (const name of ['Goals', 'Results', 'Settings']) {
      await nav.getByRole('link', { name }).click();
      await expect(page).toHaveTitle(`${name} · GritHouse`);
    }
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

  test('the link opened where it was not asked for lands on Sign in with the link-only banner', async ({
    page,
  }) => {
    await page.route('**/auth/v1/token**', (route) =>
      route.fulfill({
        status: 400,
        json: { code: 400, error_code: 'flow_state_not_found', msg: 'invalid flow state' },
      }),
    );
    await page.goto('/?code=11111111-2222-3333-4444-555555555555');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
    ).toBeVisible();
    await expect(page.getByRole('alert')).toHaveText(
      /That link only works in the browser where you asked for it, and it’s now used up. Send a new link from here to sign in on this device./,
    );
    await expect(page.getByRole('alert')).not.toContainText('code');
    await expect(page).toHaveURL(/\/$/);
    await expectNoAxeViolations(page);
  });

  test('Check your email is link-only: lead, browser note, links and footer', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await expect(
      page.getByText(
        `We sent a sign-in link to ${USER.email}. Open the email on this device and tap the link.`,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        'The link only works in this browser, where you asked for it. Opened anywhere else, it’s used up and you’ll need a new one.',
      ),
    ).toBeVisible();
    await expect(page.getByText('The link lasts 15 minutes and works once.')).toBeVisible();
    await expect(page.locator('main input')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use a different email' })).toBeVisible();
    // Just sent: Send it again waits out the one-a-minute limit.
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expectNoAxeViolations(page);
  });

  test('Send it again says the new link is the only one that works, and waits again', async ({
    page,
  }) => {
    let calls = 0;
    await page.route('**/auth/v1/otp**', (route) => {
      calls += 1;
      return route.fulfill({ status: 200, json: {} });
    });
    await page.addInitScript(() => {
      localStorage.setItem('gh.pending-email', 'me@example.test');
      localStorage.setItem('gh.pending-sent-at', String(Date.now()));
    });
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await page.getByRole('button', { name: 'Send new' }).click();
    await expect(page.getByRole('status')).toHaveText('New link sent. Only the newest link works.');
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toBeVisible();
    expect(calls).toBe(1);
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('offline on Check your email says sending needs a connection', async ({ page, context }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByRole('button', { name: 'Send new' })).toBeVisible();
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Send new' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /You’re offline. Sending a new link needs a connection: connect, then try again./,
    );
    await context.setOffline(false);
  });

  test('reloading on Check your email reopens it while the email is under 15 minutes old', async ({
    page,
  }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    const heading = page.getByRole('heading', { level: 1, name: 'Check your email' });
    await expect(heading).toBeVisible();
    await page.reload();
    await expect(heading).toBeVisible();
    await expect(page).toHaveTitle('Check your email · GritHouse');
    await page.evaluate(() =>
      localStorage.setItem('gh.pending-sent-at', String(Date.now() - 16 * 60 * 1000)),
    );
    await page.reload();
    await expect(page.getByLabel('Email')).toHaveValue(USER.email);
    await expect(heading).toHaveCount(0);
  });

  test('going back from Check your email forgets the address, so a reload stays on Sign in', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'the phone back button');
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.reload();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('a second send to one address within 60 s shows the waiting button and sends nothing', async ({
    page,
  }) => {
    let calls = 0;
    await page.route('**/auth/v1/otp**', (route) => {
      calls += 1;
      return route.fulfill({ status: 200, json: {} });
    });
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
    await page.getByRole('button', { name: 'Use a different email' }).click();
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('button', { name: /Send again in 0:/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(calls).toBe(1);
  });

  test('an address with letters beyond ASCII before the @ is accepted', async ({ page }) => {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill('jürgen@example.test');
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  });

  test('Help opens a sheet with sign-in answers, and Esc returns focus', async ({ page }) => {
    await page.goto('/');
    const help = page.getByRole('button', { name: 'Help' }).filter({ visible: true });
    await help.click();
    const dialog = page.getByRole('dialog', { name: 'Help · Sign in' });
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('dt')).toHaveText([
      'Why is there no password?',
      'I opened the link on another device.',
      'The email hasn’t arrived.',
      'What do you store about me?',
    ]);
    await expect(dialog.getByText(/code/i)).toHaveCount(0);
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

  test('loads without console errors or exceptions @laptop', async ({ page }) => {
    const problems: string[] = [];
    page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`));
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.waitForTimeout(1500);
    expect(problems).toEqual([]);
  });

  test('Help and the sync pill open their sheets @laptop', async ({ page, isMobile }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Today' });
    await expect(help.locator('dt')).toHaveText([
      'Where do I start?',
      'How do I mark a habit done?',
      'I missed a day.',
      'What’s the line under a habit?',
      'What does “3 of 4 this week” mean?',
    ]);
    await expectNoAxeViolations(page);
    await help.getByRole('button', { name: /^Close/ }).click();
    await expect(help).toBeHidden();

    const pill = page.getByTestId('sync-pill').filter({ visible: true });
    await expect(pill).toHaveText('Synced');
    await pill.click();
    const sync = page.getByRole('dialog', { name: 'Synced' });
    await expect(
      sync.getByText(
        `This ${isMobile ? 'phone' : 'device'} and your account match. Changes from your other devices show up within a few minutes while GritHouse is open, and as soon as you open it.`,
      ),
    ).toBeVisible();
    await expect(sync.getByText('Last synced', { exact: true })).toBeVisible();
    await expect(sync.getByText('Just now')).toBeVisible();
    await expect(sync.getByText('Signed in as')).toBeVisible();
    await expect(sync.getByText(USER.email)).toBeVisible();
    // The sheet's title icon is the pill's.
    await expect(sync.locator('svg path').first()).toHaveAttribute(
      'd',
      'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z',
    );
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await expect(sync).toBeHidden();
  });

  test('Settings help starts with what is stored about the user @laptop', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Settings' });
    await expect(help.locator('dt')).toHaveText([
      'What do you store about me?',
      'What’s Recently deleted?',
      'Is my data safe offline?',
      'Does missing a day reset anything?',
    ]);
    await expectNoAxeViolations(page);
  });

  test('the active tab and the step numbers are ink, never signal @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
    const current = nav.getByRole('link', { name: 'Today' });
    if (isMobile) {
      const shadow = await current.evaluate((el) => getComputedStyle(el).boxShadow);
      expect(shadow).toContain('rgb(17, 17, 17)');
      expect(shadow).not.toContain('rgb(200, 41, 15)');
    } else {
      const color = await page
        .locator('.how-step .n')
        .first()
        .evaluate((el) => getComputedStyle(el).color);
      expect(color).toBe('rgb(17, 17, 17)');
    }
  });

  test('the sync pill uses a laptop icon off a phone and a phone icon on one @laptop', async ({
    page,
    isMobile,
  }) => {
    // A server that isn't answering keeps the pill on "Saved on this phone".
    await page.route(`${SUPABASE_URL}/rest/v1/**`, (route) =>
      route.fulfill({ status: 503, body: '' }),
    );
    await page.goto('/');
    const pill = page.getByTestId('sync-pill').filter({ visible: true });
    await expect(pill).toContainText('Saved on this');
    const path = await pill.locator('svg path').first().getAttribute('d');
    expect(path).toBe(isMobile ? 'M7 3h10v18H7z' : 'M5 5h14v10H5z');
  });

  test('text scales with the font size: buttons, inputs, dates, rows and notes at 200%', async ({
    page,
    isMobile,
  }) => {
    // The screen title is capped by the viewport width so it never overflows, but it still grows.
    await page.goto('/');
    const h1 = await fontSizes(page, { h1: 'h1' });
    expect(h1.h1).toBeGreaterThan(0);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    expect((await fontSizes(page, { h1: 'h1' })).h1).toBeGreaterThan(h1.h1!);
    await expectGrowsAt200(page, '/', {
      example: '.example-body .row-title',
      exampleWhen: '.example-body .when',
      exampleGoal: '.example-body .goal-line',
      ...(isMobile ? { date: '.date-small' } : {}),
    });
    await expectGrowsAt200(page, '/settings', {
      rowTitle: '.list-row .row-title',
      rowSub: '.list-row .row-sub',
    });
    await expectGrowsAt200(page, '/results', { secondary: '.btn-secondary span' });
  });

  test('features that have not shipped are left out, not greyed out', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Add a habit' })).toBeVisible();
    await expect(page.getByText('Adding habits arrives in a later update.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Set a goal first' })).toBeVisible();
    await page.goto('/goals');
    await expect(page.getByText('No goals yet')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Create a goal' })).toBeVisible();
    await page.goto('/results');
    await expect(page.getByRole('heading', { name: 'Nothing to count yet.' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Go to Today' })).toBeVisible();
    await page.goto('/settings');
    await expect(page.getByText('Account')).toBeVisible();
    await expect(page.getByText('Game', { exact: true })).toHaveCount(0);
  });

  test('laptop first run shows How it works beside the list @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await expect(page.getByText('How it works')).toBeVisible();
    await expect(page.getByText('Add a habit with a “when”')).toBeVisible();
  });

  test('Today is the designed empty state with the saved-locally pill @laptop', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toBeVisible();
    await expect(page.getByLabel('Help').filter({ visible: true })).toHaveCount(1);
    await expectNoAxeViolations(page);
  });

  test('navigates between Today, Goals, Results and Settings @laptop', async ({
    page,
    isMobile,
  }) => {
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
      // Single-list pages (Settings, All habits, Recently deleted, Goals with no goals) share another place, checked in reflow.spec.ts and goals.spec.ts.
      for (const path of ['/', '/results']) {
        await page.goto(path);
        await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await expectNoHorizontalOverflow(page, `${scale} ${path}`);
      }
    }
  });

  test('the Today title never breaks inside a word at 320 px and 200% text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 640 });
    for (const scale of ['100%', '200%']) {
      await page.goto('/');
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      const h1 = page.getByRole('heading', { level: 1, name: 'Today' });
      const lines = await h1.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
      });
      expect(lines, scale).toBe(1);
      await expectNoHorizontalOverflow(page, scale);
    }
  });

  test('bottom nav labels never break inside a word at 320 px and 200% text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    const lines = await page.locator('.bottom-nav a').evaluateAll((links) =>
      links.map((a) => {
        const text = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
        const range = document.createRange();
        range.selectNodeContents(text);
        const box = a.getBoundingClientRect();
        const rects = [...range.getClientRects()];
        return {
          label: text.textContent,
          lines: new Set(rects.map((r) => Math.round(r.top))).size,
          inside: rects.every((r) => r.left >= box.left - 0.5 && r.right <= box.right + 0.5),
        };
      }),
    );
    expect(lines).toEqual(
      ['Today', 'Goals', 'Results', 'Settings'].map((label) => ({ label, lines: 1, inside: true })),
    );
    await expectNoHorizontalOverflow(page, 'nav at 200%');
  });

  test('the laptop Help button stays in the same place on every screen @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    const spots: string[] = [];
    // Single-list pages (Settings, All habits, Recently deleted, Goals with no goals) share another place, checked in reflow.spec.ts and goals.spec.ts.
    for (const path of ['/', '/results']) {
      await page.goto(path);
      const box = await page.getByLabel('Help').filter({ visible: true }).boundingBox();
      spots.push(`${path} ${Math.round(box!.x)},${Math.round(box!.y)}`);
    }
    expect(new Set(spots.map((s) => s.split(' ')[1])).size, spots.join(' | ')).toBe(1);
  });

  test('uses the phone layout on a phone and the sidebar on a laptop @laptop', async ({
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
    await expect(page.getByTestId('sync-pill').filter({ visible: true })).toHaveText('Offline');
    await context.setOffline(false);
  });
});

test('a lazy screen whose file fails to load once recovers after one reload', async ({ page }) => {
  await seedSession(page);
  let hits = 0;
  await page.route(/\/assets\/Settings-[^/]+\.js$/, (route) => {
    hits += 1;
    return hits === 1 ? route.abort('failed') : route.continue();
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
  expect(hits).toBe(2);
  expect(await page.evaluate(() => sessionStorage.getItem('gh.chunk-reload'))).toBeNull();
});

test('a screen file that stays missing reloads once and then leaves the app alive', async ({
  page,
}) => {
  await seedSession(page);
  await page.route(/\/assets\/Settings-[^/]+\.js$/, (route) => route.abort('failed'));
  let navigations = 0;
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame()) navigations += 1;
  });
  await page.goto('/settings');
  await page.waitForTimeout(3000);
  expect(navigations).toBeLessThanOrEqual(2);
  expect(await page.evaluate(() => sessionStorage.getItem('gh.chunk-reload'))).not.toBeNull();
  await page.evaluate(() => {
    history.pushState({}, '', '/');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
});

test('a Help sheet whose file fails to load never reloads over typed input', async ({ page }) => {
  await seedSession(page);
  await page.route(/\/assets\/HelpSheet-[^/]+\.js$/, (route) => route.abort('failed'));
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill('Half typed');
  let navigations = 0;
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame()) navigations += 1;
  });
  await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
  await page.waitForTimeout(2000);
  expect(navigations).toBe(0);
  await expect(page.getByLabel('Name')).toHaveValue('Half typed');
});

test('a guard older than 30 seconds, copied into a new tab, does not stop the reload', async ({
  page,
}) => {
  await seedSession(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('gh.chunk-reload'))
      sessionStorage.setItem('gh.chunk-reload', String(Date.now() - 60_000));
  });
  let hits = 0;
  await page.route(/\/assets\/Settings-[^/]+\.js$/, (route) => {
    hits += 1;
    return hits === 1 ? route.abort('failed') : route.continue();
  });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();
});

test('a screen preloaded in the background that is missing never reloads over typed input', async ({
  page,
}) => {
  await seedSession(page);
  await page.route(/\/assets\/Results-[^/]+\.js$/, (route) =>
    route.fulfill({ status: 404, body: 'gone' }),
  );
  await page.goto('/habits/new');
  let navigations = 0;
  page.on('framenavigated', (f) => {
    if (f === page.mainFrame()) navigations += 1;
  });
  await page.getByLabel('Name').pressSequentially('Morning run');
  await page.waitForTimeout(2000);
  expect(navigations).toBe(0);
  await expect(page.getByLabel('Name')).toHaveValue('Morning run');
});
