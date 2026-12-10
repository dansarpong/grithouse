import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
  USER,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const PASS = 'rain on the tin roof';
const TAGS = '/appearance/journal-tags';

interface EntryRow {
  id: string;
  body: string;
  tags: string[];
  field_hlc: { body?: string };
  conflict_of: string | null;
}

const toast = (page: Page) => page.locator('.toast-region');
const entries = (page: Page) => readTable<EntryRow>(page, 'journal_entry');
const names = (page: Page) => page.locator('.tag-name');
const counts = (page: Page) => page.locator('.tag-count');

async function go(page: Page, path: string) {
  await page.evaluate((p) => {
    history.pushState({}, '', p);
    dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

async function turnOn(page: Page) {
  await page.goto('/journal');
  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByLabel('Type it again').fill(PASS);
  await page.getByLabel('I understand a lost passphrase means a lost journal').check();
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
}

const stamp = async (page: Page) =>
  (await entries(page))
    .map((r) => r.field_hlc.body)
    .sort()
    .join();

/** A new entry with these tags: saved before and after the tags, each waited for by the stored stamp. */
async function entry(page: Page, title: string, tags: string[]) {
  await go(page, '/journal');
  await go(page, '/journal/new');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Body').fill(`Body of ${title}`);
  await expect(page.getByText('Saved, encrypted')).toBeVisible();
  const before = await stamp(page);
  await page.getByRole('button', { name: '+ Tag' }).click();
  const field = page.getByLabel('Tag', { exact: true });
  for (const t of tags) {
    await field.fill(t);
    await field.press('Enter');
  }
  await field.press('Escape');
  await expect.poll(() => stamp(page)).not.toBe(before);
}

async function seedEntries(page: Page) {
  await turnOn(page);
  await entry(page, 'One', ['work', 'family']);
  await entry(page, 'Two', ['work']);
  await entry(page, 'Three', ['travel']);
  await go(page, TAGS);
  await expect(page.getByRole('heading', { level: 1, name: 'Journal tags' })).toBeVisible();
}

test('the tags in use, A to Z with their counts; rename merges and updates the entries', async ({
  page,
}) => {
  await seedEntries(page);
  await expect(page).toHaveTitle('Journal tags · GritHouse');
  await expect(
    page.getByText('The tags your entries use, A to Z. Add a tag in an entry.'),
  ).toBeVisible();
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
  await expect(counts(page)).toHaveText(['1 entry', '1 entry', '2 entries']);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Rename work' }).click();
  const sheet = page.getByRole('dialog', { name: 'Rename “work”' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Updates 2 entries.')).toBeVisible();
  await expectNoAxeViolations(page);
  await sheet.getByLabel('Rename “work”').fill('family');
  await sheet.getByRole('button', { name: 'Rename' }).click();
  await expect(sheet).toHaveCount(0);

  // Onto a tag an entry already has: one tag, no duplicate.
  await expect(names(page)).toHaveText(['family', 'travel']);
  await expect(counts(page)).toHaveText(['2 entries', '1 entry']);

  // Only ciphertext changes: no tag is ever readable in storage.
  const rows = await entries(page);
  expect(rows.every((r) => r.tags.length === 0)).toBe(true);
  expect(JSON.stringify(rows)).not.toContain('family');

  // The journal's filter reads the same list.
  await go(page, '/journal');
  const filter = page.getByRole('group', { name: 'Filter by tag' });
  await expect(filter.getByRole('button', { name: 'family' })).toBeVisible();
  await expect(filter.getByRole('button', { name: 'work' })).toHaveCount(0);
});

test('a new name is checked: 30 characters, empty asks, unchanged closes', async ({ page }) => {
  await seedEntries(page);
  await page.getByRole('button', { name: 'Rename travel' }).click();
  const sheet = page.getByRole('dialog', { name: 'Rename tag' });
  const field = sheet.getByLabel('Rename “travel”');
  await expect(sheet.getByText('Updates 1 entry.')).toBeVisible();
  await field.fill('x'.repeat(31));
  await expect(sheet.getByText('Tags are up to 30 characters.')).toBeVisible();
  await field.fill('');
  await sheet.getByRole('button', { name: 'Rename' }).click();
  await expect(sheet.getByText('Type a new name.')).toBeVisible();
  await field.fill('travel');
  await sheet.getByRole('button', { name: 'Rename' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
});

test('remove asks first, says what it did, and Undo puts the tag back', async ({ page }) => {
  await seedEntries(page);
  await page.getByRole('button', { name: 'Remove travel from every entry' }).click();
  const sheet = page.getByRole('dialog', { name: 'Remove travel from 1 entry?' });
  await expect(sheet.getByText('The entries stay.')).toBeVisible();
  await expectNoAxeViolations(page);
  await sheet.getByRole('button', { name: 'Remove tag' }).click();
  await expect(toast(page)).toContainText('Removed “travel” from 1 entry');
  await expect(names(page)).toHaveText(['family', 'work']);

  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
  await expect(counts(page).nth(1)).toHaveText('1 entry');

  // Cancel changes nothing.
  await page.getByRole('button', { name: 'Remove work from every entry' }).click();
  await page
    .getByRole('dialog', { name: 'Remove work from 2 entries?' })
    .getByRole('button', { name: 'Cancel' })
    .click();
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
});

test('a locked journal asks for the passphrase first; an interrupted change is finished', async ({
  page,
}) => {
  await seedEntries(page);
  // A rename that was started and not finished: the marker is on this device, the tags are untouched.
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('meta', 'readwrite');
          tx.objectStore('meta').put({
            key: 'journal_tag_job',
            value: { kind: 'rename', from: 'work', to: 'job', total: 2 },
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    `grithouse-${USER.id}`,
  );

  await page.reload();
  await expect(page.getByText('Your journal is locked.')).toBeVisible();
  await expect(names(page)).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: 'Unlock' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Journal tags' })).toBeVisible();
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
  await expect(
    page.getByText('Your tag change didn’t finish: 0 of 2 entries updated.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(names(page)).toHaveText(['family', 'job', 'travel']);
  await expect(page.getByText(/Your tag change didn’t finish/)).toHaveCount(0);
});

test('320px at 200% text: rows wrap, nothing breaks mid-word', async ({ page }) => {
  await seedEntries(page);
  await entry(page, 'Four', ['a'.repeat(30)]);
  await go(page, TAGS);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await expect(names(page)).toHaveCount(4);
  await expectNoHorizontalOverflow(page, 'journal tags');
  expect(await splitWords(page, 'main')).toEqual([]);
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Rename work' }).click();
  await expect(page.getByRole('dialog', { name: 'Rename “work”' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'rename sheet');
  expect(await splitWords(page, '.sheet')).toEqual([]);
});

test('@laptop the page is one 720px column with Back to Appearance and names', async ({
  page,
  isMobile,
}) => {
  await seedEntries(page);
  await expect(names(page)).toHaveText(['family', 'travel', 'work']);
  if (!isMobile)
    await expect(page.getByRole('link', { name: 'Appearance and names' })).toBeVisible();
  const width = await page.locator('.tag-box').evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeLessThanOrEqual(720);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Rename travel' }).click();
  await expect(page.getByRole('dialog', { name: 'Rename “travel”' })).toBeVisible();
  await expectNoAxeViolations(page);
});
