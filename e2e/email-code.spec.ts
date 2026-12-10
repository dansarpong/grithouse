import { expect, test, type Page } from '@playwright/test';
import { expectNoAxeViolations, expectNoHorizontalOverflow, USER } from './helpers';

// Runs against a build with VITE_EMAIL_CODE=1 (the `phone-code` project in playwright.config.ts).
test.describe('code sign-in UI (VITE_EMAIL_CODE=1)', () => {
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
    await expect(field).not.toHaveAttribute('maxlength', /.*/);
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

  test('the sixth digit fits the field at 320 px and 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openCheckEmail(page);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    const field = page.getByLabel('6-digit code');
    await field.fill('888888');
    const [scroll, client] = await field.evaluate((el) => [el.scrollWidth, el.clientWidth]);
    expect(scroll).toBeLessThanOrEqual(client!);
    await expectNoHorizontalOverflow(page);
  });

  test('a failure that is not about the code does not say the code is wrong', async ({ page }) => {
    await page.route('**/auth/v1/verify**', (route) =>
      route.fulfill({ status: 500, json: { msg: 'boom' } }),
    );
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482913');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
    await expect(page.getByText('That code doesn’t match.')).toHaveCount(0);
  });

  test('Help answers mention the code', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).click();
    await expect(page.getByRole('dialog', { name: 'Help · Sign in' }).locator('dt')).toHaveText([
      'Why is there no password?',
      'I opened the link on another device.',
      'The email hasn’t arrived.',
      'What do you store about me?',
      'Is GritHouse open source?',
    ]);
  });

  test('banners sit between the code field and the button', async ({ page }) => {
    await page.route('**/auth/v1/verify**', (route) =>
      route.fulfill({
        status: 429,
        json: { code: 429, error_code: 'over_request_rate_limit', msg: 'Too many requests' },
      }),
    );
    await openCheckEmail(page);
    await page.getByLabel('6-digit code').fill('482913');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    const alert = (await page.getByRole('alert').boundingBox())!;
    const field = (await page.getByLabel('6-digit code').boundingBox())!;
    const button = (await page.getByRole('button', { name: /Try again in/ }).boundingBox())!;
    expect(alert.y).toBeGreaterThan(field.y);
    expect(alert.y + alert.height).toBeLessThanOrEqual(button.y);
  });
});
