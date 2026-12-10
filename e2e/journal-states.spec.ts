import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  patchRows,
  readTable,
  seedSession,
  splitWords,
  USER,
} from './helpers';

// The journal's other designed states: the review screen, the tag picker, paging, the Finish banner and
// the failure screens. Rows that need another device are written into IndexedDB as a pull would store them.
test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const PASS = 'rain on the tin roof';
const toast = (page: Page) => page.locator('.toast-region');
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

interface Row {
  id: string;
  local_date: string;
  conflict_of: string | null;
  field_hlc: Record<string, string>;
  [k: string]: unknown;
}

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

async function unlock(page: Page) {
  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: 'Unlock' }).click();
}

async function write(page: Page, title: string, body: string, tag?: string) {
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Body').fill(body);
  if (tag) {
    await page.getByRole('button', { name: '+ Tag' }).click();
    await page.getByLabel('Tag', { exact: true }).fill(tag);
    await page.getByLabel('Tag', { exact: true }).press('Enter');
    await expect(page.getByRole('button', { name: `Remove tag ${tag}` })).toBeVisible();
  }
  await expect(page.getByText('Saved, encrypted')).toBeVisible();
}

const entries = (page: Page) => readTable<Row>(page, 'journal_entry');

/** Stores more rows beside an entry, the way a pull leaves them. */
async function addRows(page: Page, rows: Record<string, unknown>[]) {
  await page.evaluate(
    ({ name, rows }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('journal_entry', 'readwrite');
          for (const r of rows) tx.objectStore('journal_entry').put(r);
          tx.oncomplete = () => (db.close(), resolve());
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: `grithouse-${USER.id}`, rows },
  );
}

/** Another device's version of the first entry: its ciphertext is bound to the entry, so it reads. */
async function keepOtherVersion(page: Page) {
  const [row] = await entries(page);
  await addRows(page, [
    {
      ...row,
      id: '0190bbbb-0000-7000-8000-000000000001',
      conflict_of: row!.id,
      field_hlc: { ...row!.field_hlc, body: '000000000001-0000-otherdevice' },
    },
  ]);
}

async function reopen(page: Page) {
  await page.goto('/journal');
  await unlock(page);
  await expect(page.getByRole('button', { name: 'Lock journal' })).toBeVisible();
}

test('the review screen: both versions, and each outcome says what it did', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await keepOtherVersion(page);
  await reopen(page);
  await expect(page.getByText('Edited on two devices')).toBeVisible();

  await page.getByRole('link', { name: /Sunday notes/ }).click();
  await expect(page.getByText('Edited on two devices. Both versions are kept.')).toBeVisible();
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page).toHaveURL(/\/review$/);
  await expect(page.getByRole('region', { name: /Current · this device/ })).toBeVisible();
  await expect(page.getByRole('region', { name: /Other version · another device/ })).toBeVisible();
  await expectNoAxeViolations(page);

  await page.getByRole('button', { name: 'Keep both as separate entries' }).click();
  await expect(toast(page)).toContainText('Kept both');
  await expect(toast(page)).toContainText('The other is now its own entry');
  await go(page, '/journal');
  await expect(page.getByRole('link', { name: /Sunday notes/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: /\(other version\)/ })).toHaveCount(1);
  await expect(page.getByText('Edited on two devices')).toHaveCount(0);
});

test('Use the other version and Keep current say what they deleted, and Undo brings it back', async ({
  page,
}) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await keepOtherVersion(page);
  await reopen(page);
  await page.getByRole('link', { name: /Sunday notes/ }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Use the other version' }).click();
  await expect(toast(page)).toContainText('Using the other version');
  await expect(toast(page)).toContainText('The one it replaced is deleted');
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.toast')).toHaveCount(0);

  await go(page, '/journal');
  await page.getByRole('link', { name: /Sunday notes/ }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await page.getByRole('button', { name: 'Keep current', exact: true }).click();
  await expect(toast(page)).toContainText('Kept the current version');
  await expect(toast(page)).toContainText('The other one is deleted');
});

test('@laptop the review shows the two versions side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await keepOtherVersion(page);
  await reopen(page);
  await page.getByRole('button', { name: 'Review' }).click();
  const current = (await page
    .getByRole('region', { name: /Current · this device/ })
    .boundingBox())!;
  const other = (await page
    .getByRole('region', { name: /Other version · another device/ })
    .boundingBox())!;
  expect(current.x).toBeLessThan(other.x);
  expect(Math.abs(current.y - other.y)).toBeLessThan(2);
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 8000 });
  await expectNoAxeViolations(page);
});

test('the tag filters show seven, and More tags opens the rest', async ({ page }) => {
  await turnOn(page);
  const tags = ['work', 'health', 'ideas', 'people', 'family', 'sleep', 'money', 'travel', 'books'];
  for (const [i, tag] of tags.entries()) {
    await go(page, '/journal');
    await go(page, '/journal/new');
    await write(page, `Entry ${i + 1}`, `Body ${i + 1}.`, tag);
  }
  await go(page, '/journal');
  const filters = page.getByRole('group', { name: 'Filter by tag' });
  await expect(filters.getByRole('button')).toHaveCount(9);
  await filters.getByRole('button', { name: 'More tags · 2' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expectNoAxeViolations(page);
  await sheet.getByRole('radio', { name: 'books' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(filters.getByRole('button', { name: 'books' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('link', { name: /Entry 9/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Entry 1\b/ })).toHaveCount(0);
  await filters.getByRole('button', { name: 'All' }).click();
  await expect(page.getByRole('link', { name: /Entry 1\b/ })).toBeVisible();
});

test('a long journal shows 50 and Show 50 older adds the next', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Newest', 'Written today.');
  const [row] = await entries(page);
  // 110 older rows that this key cannot read: they still list, as "can't be read".
  await addRows(
    page,
    Array.from({ length: 110 }, (_, i) => ({
      ...row,
      id: `0190cccc-0000-7000-8000-${String(i).padStart(12, '0')}`,
      local_date: new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10),
    })),
  );
  await reopen(page);
  const rows = page.locator('.jrow');
  await expect(rows).toHaveCount(50);
  await page.getByRole('button', { name: 'Show 50 older' }).click();
  await expect(rows).toHaveCount(100);
  await page.getByRole('button', { name: 'Show 11 older' }).click();
  await expect(rows).toHaveCount(111);
  await expect(page.getByRole('button', { name: /older$/ })).toHaveCount(0);
});

async function breakCheck(page: Page, change: (check: Record<string, unknown>) => unknown) {
  const [settings] = await readTable<{ journal_key: Record<string, unknown> }>(
    page,
    'user_settings',
  );
  await patchRows(page, 'user_settings', { journal_key: change({ ...settings!.journal_key }) });
}

test('a key check from a newer version asks for an update; a damaged one offers Start again', async ({
  page,
}) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await breakCheck(page, (c) => ({ ...c, kdf: 'argon2id:3:64' }));
  await page.goto('/journal');
  await expect(
    page.getByRole('heading', { name: 'This journal needs a newer GritHouse.' }),
  ).toBeVisible();
  await expect(
    page.getByText('It was set up on a device with a newer version. Update to open it here.'),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();
  await expectNoAxeViolations(page);

  await breakCheck(page, (c) => ({ ...c, kdf: 'pbkdf2-sha256:600000:32', verifier: '***' }));
  await page.goto('/journal');
  await expect(page.getByRole('heading', { name: 'Your journal can’t be opened.' })).toBeVisible();
  await expectNoAxeViolations(page);
  await page.getByRole('link', { name: 'Start again' }).click();
  await expect(h1(page, 'Journal')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start the journal again?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete 1 entry' })).toBeVisible();
});

test('Start again with no entries goes straight to a new passphrase', async ({ page }) => {
  await turnOn(page);
  await page.goto('/journal');
  await expect(page.getByText('Enter your passphrase to write in it.')).toBeVisible();
  await page.getByRole('link', { name: 'Forgot your passphrase?' }).click();
  await expect(page.getByRole('heading', { name: 'Start the journal again?' })).toBeVisible();
  await expect(
    page.getByText(
      'Nobody can open your journal without the passphrase, including us. You have no entries, so nothing is lost: set a new passphrase.',
    ),
  ).toBeVisible();
  await expect(page.getByLabel('Type “delete” to confirm')).toHaveCount(0);
  await expectNoAxeViolations(page);
  await page.getByRole('button', { name: 'Set a new passphrase' }).click();
  await expect(page.getByRole('button', { name: 'Turn on journal' })).toBeVisible();
  const again = 'a different passphrase now';
  await page.getByLabel('Passphrase', { exact: true }).fill(again);
  await page.getByLabel('Type it again').fill(again);
  await page.getByLabel('I understand a lost passphrase means a lost journal').check();
  await page.getByRole('button', { name: 'Turn on journal' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
  await page.goto('/journal');
  await page.getByLabel('Passphrase', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('That isn’t the passphrase. Check it and try again.')).toBeVisible();
  await page.getByLabel('Passphrase', { exact: true }).fill(again);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByText('Nothing written yet.')).toBeVisible();
});

test('a browser that cannot encrypt says so', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(crypto, 'subtle', { value: undefined });
  });
  await page.goto('/journal');
  await expect(
    page.getByRole('heading', { name: 'This browser can’t encrypt your journal.' }),
  ).toBeVisible();
  await expect(
    page.getByText('Open GritHouse in an up-to-date Chrome, Safari, Firefox or Edge.'),
  ).toBeVisible();
  await expectNoAxeViolations(page);
});

test('an interrupted passphrase change shows the Finish banner', async ({ page }) => {
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  const [first] = await entries(page);
  await go(page, '/journal');
  await go(page, '/journal/new');
  await write(page, 'Second', 'Another.');
  // One row that cannot be re-encrypted keeps the change unfinished, as an interruption would.
  await patchRows(page, 'journal_entry', { body: 'AAAA' }, { id: first!.id });
  await go(page, '/settings/journal/change');
  await page.getByLabel('Current passphrase').fill(PASS);
  await page.getByLabel('New passphrase').fill('a brand new passphrase');
  await page.getByLabel('Type it again').fill('a brand new passphrase');
  await page.getByRole('button', { name: 'Change passphrase' }).click();
  await expect(toast(page)).toContainText('Passphrase changed');
  await go(page, '/journal');
  await expect(page.getByText(/Finishing your passphrase change: \d+ of 2 done\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  // The toast fades out on its own; axe would read its colours mid-fade.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 10_000 });
  await expectNoAxeViolations(page);
});

test('320px at 200% text: the review, the filters and the failure screens fit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'Sunday notes', 'Good week for code.');
  await keepOtherVersion(page);
  await reopen(page);
  await page.getByRole('link', { name: /Sunday notes/ }).click();
  await page.getByRole('button', { name: 'Review' }).click();
  await expectNoHorizontalOverflow(page, 'review');
  expect(await splitWords(page)).toEqual([]);
  await breakCheck(page, (c) => ({ ...c, kdf: 'argon2id:3:64' }));
  await page.goto('/journal');
  await expect(page.getByRole('button', { name: 'Update' })).toBeVisible();
  await expectNoHorizontalOverflow(page, 'newer');
  expect(await splitWords(page)).toEqual([]);
});

test('@laptop New entry right after writing one opens a blank entry', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'First', 'One.');
  await page.getByRole('link', { name: 'New entry' }).click();
  await expect(page.getByLabel('Title')).toHaveValue('');
  await expect(page.getByLabel('Body')).toBeFocused();
  await write(page, 'Second', 'Two.');
  await expect(page.getByRole('link', { name: /First/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Second/ })).toBeVisible();
  expect(await entries(page)).toHaveLength(2);
});

test('@laptop the list title row holds the H1, Lock, New entry and Capture on one line, and large text moves the three together under it (#243)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await turnOn(page);
  await page.getByRole('link', { name: 'Write the first entry' }).click();
  await write(page, 'First', 'One.');
  const h1 = page.getByRole('heading', { level: 1, name: 'Journal' });
  const lock = page.getByRole('button', { name: 'Lock journal' });
  const pen = page.getByRole('link', { name: 'New entry' });
  const plus = page.getByRole('button', { name: 'Capture to inbox' }).filter({ visible: true });
  await expect(page.getByRole('button', { name: 'New entry' })).toHaveCount(0);
  await expect(page.locator('.title-row .btn-primary')).toHaveCount(0);
  const boxes = async () => ({
    h1: (await h1.boundingBox())!,
    lock: (await lock.boundingBox())!,
    pen: (await pen.boundingBox())!,
    plus: (await plus.boundingBox())!,
  });
  expect(await h1.evaluate((e) => getComputedStyle(e).fontSize)).toBe('40px');
  let b = await boxes();
  for (const k of ['lock', 'pen', 'plus'] as const) {
    expect(b[k].width).toBe(44);
    expect(b[k].height).toBe(44);
    expect(b[k].y + b[k].height / 2).toBeGreaterThan(b.h1.y);
    expect(b[k].y + b[k].height / 2).toBeLessThan(b.h1.y + b.h1.height + 8);
    expect(b[k].x).toBeGreaterThan(b.h1.x + b.h1.width - 1);
  }
  expect(b.lock.x).toBeLessThan(b.pen.x);
  expect(b.pen.x).toBeLessThan(b.plus.x);
  await page.addStyleTag({ content: 'html { font-size: 200%; }' });
  await expect(async () => {
    b = await boxes();
    expect(b.lock.y).toBeGreaterThanOrEqual(b.h1.y + b.h1.height - 1);
    expect(Math.abs(b.lock.y - b.pen.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.lock.y - b.plus.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(b.lock.x - b.h1.x)).toBeLessThanOrEqual(2);
    expect(b.lock.x).toBeLessThan(b.pen.x);
    expect(b.pen.x).toBeLessThan(b.plus.x);
  }).toPass();
});
