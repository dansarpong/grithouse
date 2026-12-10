import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  splitWords,
  turnListsOn,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

interface ItemRow {
  id: string;
  list: string;
  title: string;
  note: string | null;
  status: string;
  finished_on: string | null;
  sort_order: number;
  deleted_at: string | null;
}

const items = (page: Page) => readTable<ItemRow>(page, 'list_item');
const toast = (page: Page) => page.locator('.toast-region');
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name });
const row = (page: Page, title: string) =>
  page
    .getByRole('link', { name: new RegExp(`^${title}, `) })
    .filter({ visible: true })
    .first();

/** The app opened once so its database exists, the lists turned on, then the page asked for. */
async function open(page: Page, path: string, on = true) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  if (on) await turnListsOn(page);
  await page.goto(path);
}

async function addBook(page: Page, title: string, note = '', where = '') {
  await page.getByRole('button', { name: 'Add book' }).click();
  const dialog = sheet(page, 'Add book');
  await dialog.getByLabel('Title').fill(title);
  if (note) await dialog.getByLabel('Note (optional)').fill(note);
  if (where) await dialog.getByRole('button', { name: where }).click();
  await dialog.getByRole('button', { name: 'Add book' }).click();
  await expect(dialog).toBeHidden();
}

test.describe('off by default', () => {
  test('the pages say it is off, More has no Lists, nothing is Not found', async ({ page }) => {
    await open(page, '/lists/reading', false);
    await expect(page.getByRole('heading', { level: 1, name: 'Reading' })).toBeVisible();
    await expect(page.getByText('Reading and Ideas is off.')).toBeVisible();
    await expect(page).toHaveTitle('Reading · GritHouse');
    await expectNoAxeViolations(page);
    await page.goto('/lists/ideas/0190aaaa-0000-7000-8000-000000000001');
    await expect(page.getByText('Reading and Ideas is off.')).toBeVisible();
    await page.goto('/more');
    await expect(page.getByRole('heading', { level: 1, name: 'More' })).toBeVisible();
    await expect(page.getByText('Lists', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Reading/ })).toHaveCount(0);
  });

  test('More lists Reading and Ideas with their live counts once on', async ({ page }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Atomic Habits');
    await addBook(page, 'Persepolis', '', 'Finished');
    await page.goto('/more');
    const reading = page.getByRole('link', { name: /^Reading/ }).filter({ visible: true });
    await expect(reading).toContainText('1');
    await reading.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Reading' })).toBeVisible();
    await expect(page).toHaveURL(/\/lists\/reading$/);
  });
});

test.describe('Reading', () => {
  test('add, edit, move, finish, delete and restore a book', async ({ page }) => {
    await open(page, '/lists/reading');
    await expect(page.getByText('No books yet.')).toBeVisible();

    // Add: empty title, then a title; Enter keeps the sheet open for the next one.
    await page.getByRole('button', { name: 'Add book' }).click();
    const dialog = sheet(page, 'Add book');
    await dialog.getByRole('button', { name: 'Add book' }).click();
    await expect(dialog.getByText('Give it a title.')).toBeVisible();
    await dialog.getByLabel('Title').fill('Four Thousand Weeks');
    await dialog.getByLabel('Title').press('Enter');
    await expect(dialog.getByRole('status')).toHaveText('Added Four Thousand Weeks.');
    await expect(dialog.getByLabel('Title')).toHaveValue('');
    await dialog.getByLabel('Title').fill('Atomic Habits');
    await dialog.getByLabel('Note (optional)').fill('Chapter 4 next.\nSecond line');
    await dialog.getByRole('button', { name: 'Reading now' }).click();
    await dialog.getByRole('button', { name: 'Add book' }).click();
    await expect(dialog).toBeHidden();

    await expect(row(page, 'Atomic Habits')).toContainText('Chapter 4 next.');
    await expect(row(page, 'Atomic Habits')).not.toContainText('Second line');
    await expect(page.getByRole('heading', { level: 2, name: 'Reading now' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Next' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Reading · 2' })).toBeVisible();

    // Edit: the page, then Save.
    await row(page, 'Atomic Habits').click();
    await expect(page.getByRole('heading', { level: 1, name: 'Atomic Habits' })).toBeVisible();
    await expect(page).toHaveTitle('Atomic Habits · GritHouse');
    await page.getByLabel('Title').fill('Atomic Habits (2018)');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Reading' })).toBeVisible();
    await expect(row(page, 'Atomic Habits \\(2018\\)')).toBeVisible();

    // Move to Finished with a past day: toast with Undo, and the finished line.
    await row(page, 'Atomic Habits \\(2018\\)').click();
    await page.getByRole('button', { name: 'Finished', exact: true }).click();
    await expect(page.getByLabel('Finished on')).toHaveValue('2026-12-06');
    await page.getByLabel('Finished on').fill('2026-11-02');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page)).toContainText('Moved to Finished');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect
      .poll(async () => (await items(page)).find((i) => i.title.startsWith('Atomic'))?.status)
      .toBe('now');
    await row(page, 'Atomic Habits \\(2018\\)').click();
    await page.getByRole('button', { name: 'Finished', exact: true }).click();
    await page.getByLabel('Finished on').fill('2026-11-02');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const finishedRows = await items(page);
    expect(finishedRows.find((i) => i.status === 'finished')?.finished_on).toBe('2026-11-02');
    await expect(page.getByRole('button', { name: 'Show finished · 1' })).toBeVisible();
    await page.getByRole('button', { name: 'Show finished · 1' }).click();
    await expect(row(page, 'Atomic Habits \\(2018\\)')).toContainText('Finished 2 Nov');
    await expect(page.getByRole('button', { name: 'Hide finished' })).toBeVisible();

    // A finished day after today is refused.
    await row(page, 'Atomic Habits \\(2018\\)').click();
    await page.getByLabel('Finished on').fill('2026-12-07');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Finished on')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('It can’t be later than today.')).toBeVisible();
    await page.getByLabel('Finished on').fill('');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText('Give the day it was finished.')).toBeVisible();
    expect((await items(page)).find((i) => i.status === 'finished')?.finished_on).toBe(
      '2026-11-02',
    );

    // Delete, Undo, delete again, then Recently deleted.
    await page.getByRole('button', { name: 'Delete book' }).click();
    await expect(toast(page)).toContainText('Book deleted');
    await expect(toast(page)).toContainText('Find it in Recently deleted');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect.poll(async () => (await items(page)).filter((i) => !i.deleted_at).length).toBe(2);
    await expect(page.getByRole('button', { name: 'Hide finished' })).toBeVisible();
    await row(page, 'Atomic Habits \\(2018\\)').click();
    await page.getByRole('button', { name: 'Delete book' }).click();
    await expect(toast(page)).toContainText('Book deleted');
    await page.goto('/settings/deleted');
    await expect(page.getByText('Reading · 30 days left')).toBeVisible();
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(toast(page)).toContainText('Atomic Habits (2018) restored');
    await expect(toast(page)).toContainText('Back in Reading');
    await page.goto('/settings');
    await expect(page.locator('.row-right').filter({ hasText: 'None' })).toBeVisible();
  });

  test('Ideas use Working on, Later and Done, with their own empty state and tab links', async ({
    page,
  }) => {
    await open(page, '/lists/reading');
    await page.getByRole('link', { name: 'Ideas · 0' }).click();
    await expect(page).toHaveURL(/\/lists\/ideas$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Ideas' })).toBeVisible();
    await expect(page).toHaveTitle('Ideas · GritHouse');
    await expect(page.getByText('No ideas yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Add idea' }).click();
    const dialog = sheet(page, 'Add idea');
    await dialog.getByLabel('Title').fill('Walk to work on Fridays');
    await expect(dialog.getByRole('button', { name: 'Working on' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Later' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await dialog.getByRole('button', { name: 'Add idea' }).click();
    await expect(page.getByRole('heading', { level: 2, name: 'Later' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ideas · 1' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await row(page, 'Walk to work on Fridays').click();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page)).toContainText('Moved to Done');
    await expect(page.getByRole('button', { name: 'Show finished · 1' })).toBeVisible();
  });

  test('Add as Finished shows Finished on, and another year shows its year', async ({ page }) => {
    await open(page, '/lists/reading');
    await page.getByRole('button', { name: 'Add book' }).click();
    const finishing = sheet(page, 'Add book');
    await expect(finishing.getByLabel('Finished on')).toHaveCount(0);
    await finishing.getByRole('button', { name: 'Finished', exact: true }).click();
    await expect(finishing.getByLabel('Finished on')).toHaveValue('2026-12-06');
    await expect(finishing.getByText('Today or an earlier day.')).toBeVisible();
    await finishing.getByLabel('Finished on').fill('2025-11-02');
    await finishing.getByLabel('Title').fill('Persepolis');
    await finishing.getByRole('button', { name: 'Add book' }).click();
    await expect(finishing).toBeHidden();
    await page.getByRole('button', { name: 'Show finished · 1' }).click();
    await expect(row(page, 'Persepolis')).toContainText('Finished 2 Nov 2025');
  });

  test('only finished items: Nothing being read now, then Show finished', async ({ page }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Persepolis', '', 'Finished');
    await expect(page.getByText('Nothing being read now.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Show finished · 1' })).toBeVisible();
    await expect((await items(page))[0]!.finished_on).toBe('2026-12-06');
  });

  test('the Ideas page with only finished ideas says Nothing being worked on now', async ({
    page,
  }) => {
    await open(page, '/lists/ideas');
    await page.getByRole('button', { name: 'Add idea' }).click();
    const dialog = sheet(page, 'Add idea');
    await dialog.getByLabel('Title').fill('Tiny app');
    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await dialog.getByRole('button', { name: 'Add idea' }).click();
    await expect(page.getByText('Nothing being worked on now.')).toBeVisible();
  });

  test('leaving typed text asks first: Keep editing keeps it, Leave drops it', async ({ page }) => {
    await open(page, '/lists/reading');
    await page.getByRole('button', { name: 'Add book' }).click();
    const dialog = sheet(page, 'Add book');
    await dialog.getByRole('button', { name: 'Close' }).click(); // empty: closes at once
    await expect(dialog).toBeHidden();
    await page.getByRole('button', { name: 'Add book' }).click();
    await dialog.getByLabel('Title').fill('Half typed');
    await dialog.getByRole('button', { name: 'Close' }).click();
    const ask = sheet(page, 'Leave without saving?');
    await expect(ask.getByText('This book won’t be added.')).toBeVisible();
    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(sheet(page, 'Add book').getByLabel('Title')).toHaveValue('Half typed');
    await sheet(page, 'Add book').getByRole('button', { name: 'Close' }).click();
    await sheet(page, 'Leave without saving?').getByRole('button', { name: 'Leave' }).click();
    await expect(sheet(page, 'Add book')).toBeHidden();
    expect(await items(page)).toHaveLength(0);
    await page.getByRole('button', { name: 'Add book' }).click();
    await expect(sheet(page, 'Add book').getByLabel('Title')).toHaveValue('');
  });

  test('an edit with changed text asks before Back; Keep editing stays', async ({ page }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Atomic Habits');
    await row(page, 'Atomic Habits').click();
    await page.getByLabel('Title').fill('Atomic Habits 2');
    await page.getByRole('link', { name: 'Back' }).click();
    const ask = sheet(page, 'Leave without saving?');
    await expect(ask.getByText('Your changes to this book will be lost.')).toBeVisible();
    await ask.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByLabel('Title')).toHaveValue('Atomic Habits 2');
    await page.getByRole('link', { name: 'Back' }).click();
    await sheet(page, 'Leave without saving?').getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL(/\/lists\/reading$/);
  });

  test('reorder with the arrows, announced, saved and disabled at the ends', async ({ page }) => {
    await open(page, '/lists/reading');
    for (const t of ['One', 'Two', 'Three']) await addBook(page, t);
    await page.getByRole('button', { name: 'Reorder Next' }).click();
    const up = (t: string) => page.getByRole('button', { name: `Move ${t} up` });
    const down = (t: string) => page.getByRole('button', { name: `Move ${t} down` });
    await expect(up('One')).toBeDisabled();
    await expect(down('Three')).toBeDisabled();
    await down('One').click();
    await expect(page.getByText('One moved to position 2 of 3 in Next.')).toBeAttached();
    await expect(down('One')).toBeFocused();
    await up('Three').click();
    await up('Three').click();
    await expect(up('Three')).toBeDisabled();
    await expect(down('Three')).toBeFocused();
    await page.getByRole('button', { name: 'Done' }).click();
    const rows = (await items(page)).sort((a, b) => a.sort_order - b.sort_order);
    expect(rows.map((r) => r.title)).toEqual(['Three', 'Two', 'One']);
    await expect(page.getByRole('link', { name: /^Three, / })).toBeVisible();
  });

  test('dragging the grip moves a row and Escape returns it', async ({ page }) => {
    await open(page, '/lists/reading');
    for (const t of ['One', 'Two', 'Three']) await addBook(page, t);
    await page.getByRole('button', { name: 'Reorder Next' }).click();
    const grip = (t: string) =>
      page.locator('.reorder-row').filter({ hasText: t }).locator('.reorder-grip');
    const from = (await grip('One').boundingBox())!;
    const to = (await page.locator('.reorder-row').filter({ hasText: 'Three' }).boundingBox())!;
    await page.mouse.move(from.x + 10, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, to.y + to.height - 4, { steps: 8 });
    await expect(page.locator('.drop-line')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect((await items(page)).map((r) => r.title).sort()).toEqual(['One', 'Three', 'Two']);
    expect(
      (await items(page)).sort((a, b) => a.sort_order - b.sort_order).map((r) => r.title),
    ).toEqual(['One', 'Two', 'Three']);
    await page.mouse.move(from.x + 10, from.y + 20);
    await page.mouse.down();
    await page.mouse.move(from.x + 10, to.y + to.height - 4, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () =>
        (await items(page)).sort((a, b) => a.sort_order - b.sort_order).map((r) => r.title),
      )
      .toEqual(['Two', 'Three', 'One']);
  });

  test('a save that cannot be written says so and keeps what was typed', async ({ page }) => {
    await page.addInitScript(() => {
      for (const m of ['put', 'add'] as const) {
        const orig = IDBObjectStore.prototype[m];
        IDBObjectStore.prototype[m] = function (...args: Parameters<typeof orig>) {
          const w = window as unknown as { failPut?: string };
          if (this.name === 'list_item' && w.failPut) throw new DOMException('no', w.failPut);
          return orig.apply(this, args);
        };
      }
    });
    await open(page, '/lists/reading');
    await page.getByRole('button', { name: 'Add book' }).click();
    const dialog = sheet(page, 'Add book');
    await dialog.getByLabel('Title').fill('Kept text');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = 'DataError';
    });
    await dialog.getByRole('button', { name: 'Add book' }).click();
    await expect(page.getByRole('alert')).toContainText('Couldn’t save.');
    await expect(page.getByRole('alert')).toContainText('Try again.');
    await expect(dialog.getByLabel('Title')).toHaveValue('Kept text');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = 'QuotaExceededError';
    });
    await dialog.getByRole('button', { name: 'Add book' }).click();
    await expect(page.getByRole('alert')).toContainText('out of storage');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = '';
    });
    await dialog.getByRole('button', { name: 'Add book' }).click();
    await expect(dialog).toBeHidden();
    expect((await items(page)).map((i) => i.title)).toEqual(['Kept text']);
  });

  test('the title counter shows from 255 and past 300 asks for fewer characters', async ({
    page,
  }) => {
    await open(page, '/lists/reading');
    await page.getByRole('button', { name: 'Add book' }).click();
    const dialog = sheet(page, 'Add book');
    await dialog.getByLabel('Title').fill('a'.repeat(254));
    await expect(dialog.getByText(/ \/ 300/)).toHaveCount(0);
    await dialog.getByLabel('Title').fill('a'.repeat(255));
    await expect(dialog.getByText('255 / 300')).toBeVisible();
    await dialog.getByLabel('Title').fill('a'.repeat(301));
    await expect(dialog.getByText('Up to 300 characters.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Add book' }).click();
    expect(await items(page)).toHaveLength(0);
  });

  test('an unknown book is the page Not found', async ({ page }) => {
    await open(page, '/lists/reading/0190aaaa-0000-7000-8000-000000000001');
    await expect(
      page.getByRole('heading', { level: 1, name: 'This page isn’t here.' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
  });
});

test.describe('Appearance and names', () => {
  test('the switch turns the lists on and off, with Undo and nothing deleted', async ({ page }) => {
    await open(page, '/more', false);
    await expect(page.getByText('Lists', { exact: true })).toHaveCount(0);
    await page.getByRole('link', { name: 'Appearance and names' }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: 'Appearance and names' }),
    ).toBeVisible();
    await expect(page).toHaveTitle('Appearance and names · GritHouse');
    await expectNoAxeViolations(page);
    const sw = page.getByRole('switch', { name: 'Reading and Ideas' });
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await expect(
      page.getByText('Two simple lists in More: books to read and ideas to keep.'),
    ).toBeVisible();
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    await expect
      .poll(
        async () =>
          (await readTable<{ prefs: Record<string, unknown> }>(page, 'user_settings'))[0]?.prefs,
      )
      .toEqual({ module_lists: true });
    await page.goto('/lists/reading');
    await addBook(page, 'Atomic Habits');
    await page.goto('/appearance');
    await page.getByRole('switch', { name: 'Reading and Ideas' }).click();
    await expect(toast(page)).toContainText('Reading and Ideas turned off');
    await expect(toast(page)).toContainText('Your lists are kept.');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('switch', { name: 'Reading and Ideas' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('switch', { name: 'Reading and Ideas' }).click();
    await expect(page.getByRole('switch', { name: 'Reading and Ideas' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await expect
      .poll(
        async () =>
          (await readTable<{ prefs: Record<string, unknown> }>(page, 'user_settings'))[0]?.prefs,
      )
      .toEqual({ module_lists: false });
    await page.goto('/lists/reading');
    await expect(page.getByText('Reading and Ideas is off.')).toBeVisible();
    await page.getByRole('link', { name: 'Turn it on in Appearance and names' }).click();
    await expect(page).toHaveURL(/\/appearance$/);
    await page.getByRole('switch', { name: 'Reading and Ideas' }).click();
    await expect(page.getByRole('switch', { name: 'Reading and Ideas' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await expect
      .poll(
        async () =>
          (await readTable<{ prefs: Record<string, unknown> }>(page, 'user_settings'))[0]?.prefs,
      )
      .toEqual({ module_lists: true });
    await page.goto('/lists/reading');
    await expect(row(page, 'Atomic Habits')).toBeVisible();
    expect((await items(page)).filter((i) => !i.deleted_at)).toHaveLength(1);
  });

  test('the page is clean at 320px with 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await open(page, '/appearance', false);
    await largeText(page);
    await expectNoHorizontalOverflow(page, 'appearance');
    expect(await splitWords(page, 'main')).toEqual([]);
  });
});

test.describe('a deleted book', () => {
  test('its address says it was deleted and opens Recently deleted on its row', async ({
    page,
  }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Atomic Habits');
    await row(page, 'Atomic Habits').click();
    const url = page.url();
    await page.getByRole('button', { name: 'Delete book' }).click();
    await expect(toast(page)).toContainText('Book deleted');
    await page.goto(url);
    await expect(
      page.getByRole('heading', { level: 1, name: 'This book was deleted.' }),
    ).toBeVisible();
    await expect(
      page.getByText('“Atomic Habits” is in Recently deleted for 30 more days.'),
    ).toBeVisible();
    await expect(page).toHaveTitle('Atomic Habits · GritHouse');
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Open Recently deleted' }).click();
    await expect(page.getByRole('button', { name: 'Restore' })).toBeFocused();
  });
});

test.describe('screens', () => {
  test('axe is clean on the list, the sheet, reorder and the item page', async ({ page }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Atomic Habits', 'A note', 'Reading now');
    await addBook(page, 'Local-first software');
    await addBook(page, 'Second next');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Add book' }).click();
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Reorder Next' }).click();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Done' }).click();
    await row(page, 'Atomic Habits').click();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Finished', exact: true }).click();
    await expectNoAxeViolations(page);
  });

  test.describe('at 320px with 200% text', () => {
    test.use({ viewport: { width: 320, height: 700 } });
    test('rows wrap, the tabs keep two columns, nothing splits or overflows', async ({ page }) => {
      await open(page, '/lists/reading');
      await addBook(
        page,
        'Designing Data-Intensive Applications and the long road to reliable systems',
        'Recommended by Kofi, who says it changed how he thinks about everything',
        'Reading now',
      );
      await addBook(page, 'The Brain at Rest');
      await largeText(page);
      await expectNoHorizontalOverflow(page, 'list');
      expect(await splitWords(page, 'main')).toEqual([]);
      const tabs = page.getByRole('navigation', { name: 'Lists' }).getByRole('link');
      const a = (await tabs.nth(0).boundingBox())!;
      const b = (await tabs.nth(1).boundingBox())!;
      expect(Math.abs(a.y - b.y)).toBeLessThan(1);
      await page.getByRole('button', { name: 'Add book' }).click();
      await expectNoHorizontalOverflow(page, 'sheet');
      await page.keyboard.press('Escape');
      await row(page, 'Designing.*').click();
      await expectNoHorizontalOverflow(page, 'item');
      expect(await splitWords(page, 'main')).toEqual([]);
      const where = page.getByRole('group', { name: 'Where' }).getByRole('button');
      const w0 = (await where.nth(0).boundingBox())!;
      const w1 = (await where.nth(1).boundingBox())!;
      expect(w1.y).toBeGreaterThan(w0.y);
    });

    test('reorder rows wrap and keep 44px targets', async ({ page }) => {
      await open(page, '/lists/reading');
      await addBook(page, 'One');
      await addBook(page, 'Two');
      await largeText(page);
      await page.getByRole('button', { name: 'Reorder Next' }).click();
      await expectNoHorizontalOverflow(page, 'reorder');
      for (const b of await page.locator('.reorder-arrows button').all()) {
        const box = (await b.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(43.9);
        expect(box.height).toBeGreaterThanOrEqual(43.9);
      }
    });
  });
});

test.describe('laptop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a row opens the item in the right panel, Add opens it empty @laptop', async ({ page }) => {
    await open(page, '/lists/reading');
    await addBook(page, 'Atomic Habits', 'Chapter 4 next.', 'Reading now');
    await addBook(page, 'Local-first software');
    await expectNoAxeViolations(page);
    await row(page, 'Atomic Habits').click();
    await expect(page).toHaveURL(/\/lists\/reading\/.+/);
    const panel = page.getByRole('complementary', { name: 'Book' });
    await expect(panel).toBeVisible();
    await expect(panel.getByLabel('Title')).toHaveValue('Atomic Habits');
    await expect(row(page, 'Atomic Habits')).toHaveAttribute('aria-current', 'true');
    await expect(page).toHaveTitle('Atomic Habits · GritHouse');
    await expectNoAxeViolations(page);
    await panel.getByLabel('Title').fill('Atomic Habits 2');
    await panel.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\/lists\/reading$/);
    await expect(row(page, 'Atomic Habits 2')).toBeVisible();
    // Delete from the panel, then Undo.
    await row(page, 'Atomic Habits 2').click();
    await panel.getByRole('button', { name: 'Delete book' }).click();
    await expect(toast(page)).toContainText('Book deleted');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'Atomic Habits 2')).toBeVisible();
    // Add opens the same panel empty.
    await page.getByRole('button', { name: 'Add book' }).click();
    const add = sheet(page, 'Add book');
    await expect(add).toBeVisible();
    await expect(add.getByLabel('Title')).toHaveValue('');
    await expectNoAxeViolations(page);
    await expectNoHorizontalOverflow(page, 'laptop');
    await page.keyboard.press('Escape');
    await expect(add).toBeHidden();
  });
});
