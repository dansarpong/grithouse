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
    await expect(page.getByText(USER.email)).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toBeVisible();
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

  test('Check your email stays up after typing, Send it again and Send new', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('gh.pending-email', 'me@example.test'));
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    const heading = page.getByRole('heading', { level: 1, name: 'Check your email' });
    await page.goto('/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(heading).toBeVisible();
    await page.getByLabel('6-digit code').fill('12');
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
    const long = `${'a-very-long-address-'.repeat(3)}x@example-domain-with-a-long-name.test`;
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
      'mé@example.com',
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
    await page.getByRole('button', { name: 'Send it again' }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /Too many links asked for. You can send another in a minute./,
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

  test('laptop sign-in and Check your email follow L1-SignIn and L1-CheckEmail', async ({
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
    await expect(page.getByRole('button', { name: 'Send it again' })).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Sign in' }).click();
    await expect(page.getByLabel('Email')).toBeVisible();
  });

  test('every screen sets its page title', async ({ page }) => {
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

  async function openCheckEmail(page: Page) {
    await page.route('**/auth/v1/otp**', (route) => route.fulfill({ status: 200, json: {} }));
    await page.goto('/');
    await page.getByLabel('Email').fill(USER.email);
    await page.getByRole('button', { name: 'Email me a sign-in link' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
  }

  test('the code field is one numeric one-time-code input that keeps only digits', async ({
    page,
  }) => {
    await openCheckEmail(page);
    await expect(
      page.getByText('We sent a sign-in link and a 6-digit code to', { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByText('The link and the code last 15 minutes and work once.'),
    ).toBeVisible();
    const field = page.getByLabel('6-digit code');
    await expect(field).toHaveAttribute('inputmode', 'numeric');
    await expect(field).toHaveAttribute('autocomplete', 'one-time-code');
    await expect(field).toHaveAttribute('maxlength', '7');
    await expect(
      page.getByText('From the same email. Use it if the link opened somewhere else.'),
    ).toBeVisible();
    await field.fill('482 913');
    await expect(field).toHaveValue('482913');
    await field.fill('482-913-55');
    await expect(field).toHaveValue('482913');
    await expect(page.getByLabel('Or paste the link here')).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('fewer than six digits shows the field error and sends nothing', async ({ page }) => {
    let verifies = 0;
    await page.route('**/auth/v1/verify**', (route) => {
      verifies += 1;
      return route.fulfill({ status: 200, json: {} });
    });
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('4829');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByText('Enter all 6 digits from the email.')).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('6-digit code')).toBeFocused();
    await expectNoAxeViolations(page);
    await page.getByLabel('6-digit code').fill('48291');
    await expect(page.getByText('Enter all 6 digits from the email.')).toHaveCount(0);
    expect(verifies).toBe(0);
  });

  test('a code the server refuses shows the wrong-code field error', async ({ page }) => {
    await page.route('**/auth/v1/verify**', (route) =>
      route.fulfill({
        status: 403,
        json: { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' },
      }),
    );
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482931');
    await page.getByLabel('6-digit code').press('Enter');
    await expect(
      page.getByText('That code doesn’t match. Use the code from the newest email.'),
    ).toBeVisible();
    await expect(page.getByLabel('6-digit code')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('6-digit code')).toBeFocused();
    await expectNoAxeViolations(page);
  });

  test('a code from an old email shows the expired banner with Send new', async ({ page }) => {
    await page.route('**/auth/v1/verify**', (route) =>
      route.fulfill({
        status: 403,
        json: { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' },
      }),
    );
    await openCheckEmail(page);
    await page.evaluate(() =>
      localStorage.setItem('gh.pending-sent-at', String(Date.now() - 16 * 60 * 1000)),
    );
    await page.getByLabel('6-digit code').fill('482913');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /That code has expired. Codes last 15 minutes./,
    );
    await expect(page.getByRole('button', { name: 'Send new' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('too many wrong codes shows a banner and a waiting button', async ({ page }) => {
    await page.route('**/auth/v1/verify**', (route) =>
      route.fulfill({
        status: 429,
        json: { code: 429, error_code: 'over_request_rate_limit', msg: 'Too many requests' },
      }),
    );
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482913');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /Too many wrong codes. You can try again in a few minutes./,
    );
    await expect(page.getByRole('button', { name: /Try again in 4:5\d/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(page.getByLabel('6-digit code')).toBeEditable();
    await expectNoAxeViolations(page);
  });

  test('says so when the code is sent while offline, and keeps the button active', async ({
    page,
    context,
  }) => {
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482913');
    await context.setOffline(true);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('alert')).toHaveText(
      /You’re offline. Signing in needs a connection: connect, then try again./,
    );
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
    await expectNoAxeViolations(page);
    await context.setOffline(false);
  });

  test('shows Signing in… while the code is being checked', async ({ page }) => {
    await page.route('**/auth/v1/verify**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      await route.fulfill({ status: 403, json: { error_code: 'otp_expired', msg: 'no' } });
    });
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482913');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Signing in…' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  test('a link opened where it was not asked for lands on Sign in with the designed banner', async ({
    page,
  }) => {
    await page.route('**/auth/v1/token**', (route) =>
      route.fulfill({
        status: 400,
        json: { code: 400, error_code: 'flow_state_not_found', msg: 'invalid flow state' },
      }),
    );
    await page.goto('/?code=11111111-2222-3333-4444-555555555555');
    await expect(page.getByRole('alert')).toHaveText(
      /This link only works where you asked for it. Go back there and type the 6-digit code from the email./,
    );
    await expect(
      page.getByRole('heading', { level: 1, name: 'Habits that move your goals.' }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
    await expectNoAxeViolations(page);
    await page.getByLabel('Email').fill('x');
    await expect(page.getByRole('alert')).toHaveCount(0);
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

  test('Help and the sync pill open their sheets', async ({ page, isMobile }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Today' });
    await expect(help.locator('dt')).toHaveText([
      'Is my data safe offline?',
      'Does missing a day reset anything?',
    ]);
    await expect(help.getByText('No. Nothing resets.', { exact: true })).toBeVisible();
    await expect(help.getByText('7 days')).toHaveCount(0);
    await expectNoAxeViolations(page);
    await help.getByRole('button', { name: /^Close/ }).click();
    await expect(help).toBeHidden();

    await page.getByTestId('sync-pill').filter({ visible: true }).click();
    const sync = page.getByRole('dialog', {
      name: `Saved on this ${isMobile ? 'phone' : 'device'}`,
    });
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

  test('Settings help starts with what is stored about the user', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    const help = page.getByRole('dialog', { name: 'Help · Settings' });
    await expect(help.locator('dt')).toHaveText([
      'What do you store about me?',
      'Is my data safe offline?',
      'Does missing a day reset anything?',
    ]);
    await expectNoAxeViolations(page);
  });

  test('the active tab and the step numbers are ink, never signal', async ({ page, isMobile }) => {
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

  test('the pending note is an 18px icon and muted text', async ({ page }) => {
    await page.goto('/');
    const note = page.locator('.pending-note');
    const look = await note.evaluate((el) => {
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      return {
        w: svg.width,
        h: svg.height,
        text: getComputedStyle(el.querySelector('span')!).color,
        icon: getComputedStyle(el.querySelector('svg')!).color,
      };
    });
    expect([look.w, look.h]).toEqual([18, 18]);
    expect(look.text).toBe('rgb(94, 94, 94)');
    expect(look.icon).toBe('rgb(94, 94, 94)');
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
      note: '.pending-note span',
      ...(isMobile ? { date: '.date-small' } : {}),
    });
    await expectGrowsAt200(page, '/settings', {
      rowTitle: '.list-row .row-title',
      rowSub: '.list-row .row-sub',
    });
    await expectGrowsAt200(page, '/results', { secondary: '.btn-secondary span' });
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
    isMobile,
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
      isMobile ? 'Saved on this phone' : 'Saved on this device',
    );
    await context.setOffline(false);
  });
});
