import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const PASS = 'rain on the tin roof';

interface EntryRow {
  id: string;
  body: string;
  tags: string[];
  local_date: string;
  deleted_at: string | null;
  conflict_of: string | null;
}

const toast = (page: Page) => page.locator('.toast-region');
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** Moves inside the loaded app without a network request. */
async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function turnOn(page: Page, pass = PASS) {
  await page.goto('/journal');
  await page.getByLabel('Passphrase', { exact: true }).fill(pass);
  await page.getByLabel('Type it again').fill(pass);
  await page.getByLabel('I understand a lost passphrase means a lost journal').check();
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
}

async function unlock(page: Page, pass = PASS) {
  await page.getByLabel('Passphrase', { exact: true }).fill(pass);
  await page.getByRole('button', { name: 'Unlock' }).click();
}

async function write(page: Page, title: string, body: string) {
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Body').fill(body);
  await expect(page.getByText('Saved, encrypted')).toBeVisible();
}

const entries = (page: Page) => readTable<EntryRow>(page, 'journal_entry');

test('turning it on checks the form, then lands on the empty journal', async ({ page }) => {
  await page.goto('/journal');
  await expect(h1(page, 'Journal')).toBeVisible();
  await expect(page).toHaveTitle('Set a passphrase · GritHouse');
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(
    page.getByText('Use at least 8 characters. Four or more words is easiest to remember.'),
  ).toBeVisible();
  await expect(page.getByLabel('Passphrase', { exact: true })).toBeFocused();

  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByLabel('Type it again').fill('rain on a tin roof');
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('The two don’t match. Type it again.')).toBeVisible();

  await page.getByLabel('Type it again').fill(PASS);
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Tick this to turn on the journal.')).toBeVisible();
  await expect(
    page.getByLabel('I understand a lost passphrase means a lost journal'),
  ).toBeFocused();

  await page.getByRole('button', { name: 'Show passphrase' }).first().click();
  await expect(page.getByLabel('Passphrase', { exact: true })).toHaveAttribute('type', 'text');

  await page.getByLabel('I understand a lost passphrase means a lost journal').check();
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
  await expect(toast(page)).toContainText('Journal is on');
  await expect(page).toHaveTitle('Journal · GritHouse');
  await expectNoAxeViolations(page);
});

test('an entry saves encrypted, locks on reload and unlocks with the passphrase', async ({
  page,
}) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await expectNoAxeViolations(page);

  // Only ciphertext is stored; nothing readable reaches IndexedDB.
  const [row] = await entries(page);
  expect(JSON.stringify(row)).not.toContain('Sunday notes');
  expect(JSON.stringify(row)).not.toContain('Good week');
  expect(row!.tags).toEqual([]);

  // A link to the entry opens the unlock screen first, then the entry itself.
  await page.reload();
  await expect(page.getByText('This entry is locked.')).toBeVisible();
  await expect(page).toHaveTitle('Journal · GritHouse');
  await expect(page.getByText('Sunday notes')).toHaveCount(0);
  await expectNoAxeViolations(page);

  await unlock(page, 'not the passphrase');
  await expect(page.getByText('That isn’t the passphrase. Check it and try again.')).toBeVisible();
  await expect(page.getByLabel('Passphrase', { exact: true })).toBeFocused();

  await unlock(page);
  await expect(page.getByLabel('Title')).toHaveValue('Sunday notes');
  await go(page, '/journal');
  await expect(page.getByRole('link', { name: /Sunday notes/ })).toBeVisible();
  await expect(page.getByText('December 2026')).toBeVisible();

  await page.getByRole('button', { name: 'Lock journal' }).click();
  await expect(page.getByText('Your journal is locked.')).toBeVisible();
  await expect(
    page.getByText('1 entry is waiting. Enter your passphrase to read and write.'),
  ).toBeVisible();
  await expectNoAxeViolations(page);
});

test('tags, the date, the XP line, delete and undo', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await expect(page.getByText('+5 XP for writing today')).toBeVisible();
  await write(page, 'Called Ama', 'Long call.');
  await expect(page.getByText('+5 XP earned today')).toBeVisible();

  await page.getByRole('button', { name: '+ Tag' }).click();
  await page.getByLabel('Tag', { exact: true }).fill('people');
  await page.getByLabel('Tag', { exact: true }).press('Enter');
  await page.getByLabel('Tag', { exact: true }).fill('x'.repeat(31));
  await expect(page.getByText('Tags are up to 30 characters.')).toBeVisible();
  await page.getByLabel('Tag', { exact: true }).press('Escape');
  await expect(page.getByRole('button', { name: 'Remove tag people' })).toBeVisible();
  await expect(page.getByText('Saved, encrypted')).toBeVisible();

  await page.getByRole('button', { name: /^Date: Sunday 6 December/ }).click();
  await page.getByLabel('Date', { exact: true }).fill('2026-12-03');
  await expect(page.getByRole('button', { name: /^Date: Thursday 3 December/ })).toBeVisible();
  await expect.poll(async () => (await entries(page))[0]!.local_date).toBe('2026-12-03');

  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(toast(page)).toContainText('Called Ama deleted');
  await expect(toast(page)).toContainText('Find it in Recently deleted');
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: /Called Ama/ })).toBeVisible();
  await expect(page.locator('.jrow-sub')).toHaveText('people');
});

test('turning the module off drops the key, so turning it on asks for the passphrase', async ({
  page,
}) => {
  await turnOn(page);
  await go(page, '/appearance');
  await page.getByRole('switch', { name: 'Journal', exact: true }).click();
  await expect(toast(page)).toContainText('Journal turned off');
  await page.getByRole('switch', { name: 'Journal', exact: true }).click();
  await go(page, '/journal');
  await expect(page.getByLabel('Passphrase', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unlock' })).toBeVisible();
});

test('Lock journal drops the key; Recently deleted lists a deleted entry', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Body.');
  await page.getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
  await go(page, '/settings/deleted');
  await expect(page.locator('.deleted-name', { hasText: 'Sunday notes' })).toBeVisible();
  await expect(page.getByText(/^Journal · /)).toBeVisible();

  await go(page, '/journal');
  await page.getByRole('button', { name: 'Lock journal' }).click();
  await expect(page.getByText('Your journal is locked.')).toBeVisible();
  await go(page, '/settings/deleted');
  await expect(page.locator('.deleted-name', { hasText: 'Sunday notes' })).toHaveCount(0);
  await expect(page.getByText('Journal entry · Sun 6 Dec')).toBeVisible();

  // Restore needs no key (#133): it stays here with the locked toast.
  await page.getByRole('button', { name: /^Restore/ }).click();
  await expect(toast(page)).toContainText('Journal entry restored');
  await expect(toast(page)).toContainText('Back in Journal');
  await expect(page).toHaveURL(/\/settings\/deleted$/);
  await expect(page.getByText('Journal entry · Sun 6 Dec')).toHaveCount(0);
});

test('Settings has a Journal row; change passphrase and erase', async ({ page }) => {
  await turnOn(page);
  await go(page, '/settings');
  await expect(page.locator('a.list-row', { hasText: 'Journal' })).toContainText('On');
  await page.locator('a.list-row', { hasText: 'Journal' }).click();
  await expect(h1(page, 'Journal')).toBeVisible();
  await expect(page).toHaveTitle('Journal settings · GritHouse');
  await expect(
    page.getByText('It locks when GritHouse closes, or after 15 minutes in the background.'),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('link', { name: 'Change passphrase' }).click();
  await page.getByLabel('Current passphrase').fill('wrong wrong wrong');
  await page.getByLabel('New passphrase').fill('a brand new passphrase');
  await page.getByLabel('Type it again').fill('a brand new passphrase');
  await page.getByRole('button', { name: 'Change passphrase' }).click();
  await expect(page.getByText('That isn’t the passphrase. Check it and try again.')).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByLabel('Current passphrase').fill(PASS);
  await page.getByRole('button', { name: 'Change passphrase' }).click();
  await expect(toast(page)).toContainText('Passphrase changed');

  await page.getByRole('link', { name: 'Erase journal' }).click();
  await expect(page.getByText('Erase your journal')).toBeVisible();
  await page.getByRole('button', { name: 'Erase journal' }).click();
  await expect(page.getByText('Type delete to confirm.')).toBeVisible();
  await page.getByLabel('Type “delete” to confirm').fill('delete');
  await page.getByRole('button', { name: 'Erase journal' }).click();
  await expect(toast(page)).toContainText('Journal is off');
  await expect(page.getByLabel('Passphrase', { exact: true })).toBeVisible();
});

test('Forgot your passphrase starts the journal again', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Body.');
  await page.reload();
  await page.getByRole('link', { name: 'Forgot your passphrase?' }).click();
  await expect(page.getByText('Start the journal again?')).toBeVisible();
  await expect(page.locator('.jlead')).toContainText(
    'Starting again deletes all 1 entry on every device, then asks for a new passphrase.',
  );
  await expectNoAxeViolations(page);
  await page.getByLabel('Type “delete” to confirm').fill('delete');
  await page.getByRole('button', { name: 'Delete 1 entry' }).click();
  await expect(page.getByLabel('Passphrase', { exact: true })).toBeVisible();
  await expect(page).toHaveTitle('Set a passphrase · GritHouse');
  // The text is gone, and Recently deleted doesn't list it.
  const [row] = await entries(page);
  expect(row!.body).toBe('');
});

test('More lists Weekly results and Settings, and the tab bar has five items', async ({ page }) => {
  await page.goto('/more');
  await expect(h1(page, 'More')).toBeVisible();
  await expect(page).toHaveTitle('More · GritHouse');
  await expect(page.getByRole('link', { name: /Weekly results/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Game, data and account/ })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).getByRole('link'),
  ).toHaveText(['Today', 'Goals', 'Tasks', 'Journal', 'More']);
  await expectNoAxeViolations(page);
});

test('320px at 200% text: every journal screen fits and no word is split', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await turnOn(page);
  await expectNoHorizontalOverflow(page, 'empty');
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'A title that goes on for quite a while', 'Body text here.');
  await page.getByRole('button', { name: '+ Tag' }).click();
  await page.getByLabel('Tag', { exact: true }).fill('a longer tag name here');
  await page.getByLabel('Tag', { exact: true }).press('Enter');
  await expectNoHorizontalOverflow(page, 'entry');
  expect(await splitWords(page)).toEqual([]);
  await go(page, '/journal');
  await expectNoHorizontalOverflow(page, 'list');
  expect(await splitWords(page)).toEqual([]);
  await page.getByRole('button', { name: 'Lock journal' }).click();
  await expectNoHorizontalOverflow(page, 'locked');
  expect(await splitWords(page)).toEqual([]);
  await go(page, '/journal/forgot');
  await expectNoHorizontalOverflow(page, 'forgot');
  expect(await splitWords(page)).toEqual([]);
  await expectNoAxeViolations(page);
});

test('@laptop the list and the entry sit side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await go(page, '/journal');
  await expect(page.getByRole('link', { name: /Sunday notes/ })).toHaveAttribute(
    'aria-current',
    'true',
  );
  await expect(page.getByLabel('Title')).toHaveValue('Sunday notes');
  const side = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  await expect(side.getByRole('link')).toHaveText([
    'Today',
    'Goals',
    'Tasks',
    'Journal',
    'Results',
    'Trends',
    'Quests',
    'Achievements',
    'Reminders',
    'Settings',
  ]);
  await expect(side.getByRole('link', { name: 'Journal' })).toHaveAttribute('aria-current', 'page');
  // A toast fading in has no stable contrast.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 8000 });
  await expectNoAxeViolations(page);

  await page.getByRole('link', { name: 'New entry' }).click();
  await expect(page.getByLabel('Body')).toBeFocused();
  await page.getByLabel('Body').press('Escape');
  await page.getByRole('button', { name: 'Lock journal' }).click();
  await expect(page.getByText('This entry is locked.')).toBeVisible();
  await expectNoAxeViolations(page);
});
