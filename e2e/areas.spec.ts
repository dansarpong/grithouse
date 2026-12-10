import { expect, test, type Page } from '@playwright/test';
import { formatHlc } from '../src/core/hlc';
import {
  patchRows,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  openLow,
  readTable,
  seedSession,
  splitWords,
  USER,
} from './helpers';

// Area scores and streak freezes (M10, requests #145 to #164). The clock is Sunday 6 December 2026.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function addArea(page: Page, name: string, icon?: string) {
  await page.goto('/areas/new');
  await page.getByLabel('Name').fill(name);
  if (icon) await page.getByRole('radio', { name: icon }).click();
  await page.getByRole('button', { name: 'Create area' }).click();
  await expect(h1(page, 'Areas')).toBeVisible();
}

async function addHabit(page: Page, name: string, area?: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (area) {
    await page.getByRole('button', { name: /^Area/ }).click();
    await page.getByRole('radio', { name: area }).click();
  }
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
}

/** Starts every habit's schedule a month back, so the days before today were due. */
async function backdate(page: Page) {
  await patchRows(page, 'habit_schedule', { effective_from: '2026-11-01' });
  await page.goto('/');
}

let seq = 0;
/** Puts rows straight into IndexedDB (the app has no other way to earn a week in a test). */
async function putRows(page: Page, table: string, rows: Record<string, unknown>[]) {
  const stamped = rows.map((r, i) => {
    const hlc = formatHlc({
      physical: FIXED_NOW.getTime() - 86_400_000 + i,
      counter: 0,
      node: 'seed',
    });
    return {
      id: `0190bbbb-0000-7000-8000-${String(++seq).padStart(12, '0')}`,
      user_id: USER.id,
      created_hlc: hlc,
      updated_hlc: hlc,
      device_id: 'seed',
      deleted_at: null,
      ...r,
    };
  });
  await page.evaluate(
    ({ name, table, rows }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(table, 'readwrite');
          for (const r of rows) tx.objectStore(table).put(r);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: `grithouse-${USER.id}`, table, rows: stamped },
  );
}

const putFreezes = (
  page: Page,
  events: { kind: 'earned' | 'spent' | 'unspent'; covers: string }[],
) =>
  putRows(
    page,
    'freeze_event',
    events.map((e) => ({ kind: e.kind, local_date: '2026-12-05', covers_date: e.covers })),
  );

/** A tick on each of last week's seven days (23 to 29 November) for the only habit. */
async function perfectLastWeek(page: Page) {
  const [habit] = await readTable<{ id: string }>(page, 'habit');
  // 5 December keeps the latest check-in under a week old, so Welcome back stays out of the way.
  const days = [
    ...['23', '24', '25', '26', '27', '28', '29'].map((d) => `2026-11-${d}`),
    '2026-12-05',
  ];
  await putRows(
    page,
    'checkin',
    days.map((d) => ({ habit_id: habit!.id, local_date: d, value: 1, action: 'add' })),
  );
}

test.describe('managing areas', () => {
  test('Settings lists Areas, an empty list invites the first, and Create adds it @laptop', async ({
    page,
  }) => {
    await page.goto('/');
    await openLow(page, 'Settings');
    await page.getByRole('link', { name: /^Areas/ }).click();
    await expect(page).toHaveURL(/\/areas$/);
    await expect(page).toHaveTitle('Areas · GritHouse');
    await expect(page.getByText('No areas yet.')).toBeVisible();
    await expect(
      page.getByText(
        'An area groups habits, like Health or Craft, and gives them a score each week.',
      ),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'New area' }).click();
    await expect(
      h1(page, 'New area')
        .or(page.getByRole('heading', { name: 'New area' }))
        .first(),
    ).toBeVisible();
    await page.getByLabel('Name').fill('Health');
    await page.getByRole('radio', { name: 'moon' }).click();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Create area' }).click();
    await expect(toast(page)).toContainText('Health added');
    await expect(page.getByText('Nothing in it yet')).toBeVisible();
    await expect(
      page.getByText('Up to 8 areas. The order here is the order of the rings.'),
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
  });

  test('a name is required and may not repeat another, ignoring case', async ({ page }) => {
    await addArea(page, 'Health');
    await page.goto('/areas/new');
    await page.getByRole('button', { name: 'Create area' }).click();
    await expect(page.getByText('Give the area a name, like “Health”.')).toBeVisible();
    await expect(page.getByLabel('Name')).toBeFocused();
    await page.getByLabel('Name').fill(' health ');
    await page.getByRole('button', { name: 'Create area' }).click();
    await expect(page.getByText('You already have an area called Health.')).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  test('up and down move a row and the ends are disabled', async ({ page }) => {
    await addArea(page, 'Health');
    await addArea(page, 'Craft');
    await expect(page.getByRole('button', { name: 'Move Health up' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Move Craft down' })).toBeDisabled();
    await page.getByRole('button', { name: 'Move Craft up' }).click();
    await expect(page.locator('.area-name')).toHaveText(['Craft', 'Health']);
    await expect(page.getByRole('button', { name: 'Move Craft up' })).toBeDisabled();
  });

  test('the ninth is refused with the limit line', async ({ page }) => {
    for (let i = 1; i <= 8; i++) await addArea(page, `Area ${i}`);
    await page.getByRole('button', { name: 'New area' }).click();
    await expect(
      page.getByText('You have 8 areas, the most there can be. Delete one to add another.'),
    ).toBeFocused();
    await expect(page).toHaveURL(/\/areas$/);
  });

  test('delete asks, keeps the habits with no area, and Undo brings it back', async ({ page }) => {
    await addArea(page, 'Health');
    await addHabit(page, 'Workout', 'Health');
    await page.goto('/areas');
    await expect(page.getByText('1 habit')).toBeVisible();
    await page.getByRole('link', { name: /Health/ }).click();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await page.getByRole('button', { name: 'Delete area' }).click();
    const sheet = page.getByRole('dialog', { name: 'Delete Health?' });
    await expect(sheet).toContainText(
      'Its 1 habit stays, with no area until you restore it. You can restore it from Recently deleted for 30 days.',
    );
    await sheet.getByRole('button', { name: 'Delete area' }).click();
    await expect(h1(page, 'Areas')).toBeVisible();
    await expect(toast(page)).toContainText('Health deleted');
    await expect(toast(page)).toContainText('Find it in Recently deleted');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.area-name')).toHaveText(['Health']);
    await expect(page.getByText('1 habit')).toBeVisible();
  });

  test('Recently deleted restores an area, under a new name when taken', async ({ page }) => {
    await addArea(page, 'Health');
    await page.goto('/areas');
    await page.getByRole('link', { name: /Health/ }).click();
    await page.getByRole('button', { name: 'Delete area' }).click();
    await page
      .getByRole('dialog', { name: 'Delete Health?' })
      .getByRole('button', { name: 'Delete area' })
      .click();
    await expect(toast(page)).toContainText('Health deleted');
    await addArea(page, 'health');
    await page.goto('/settings/deleted');
    await expect(page.getByText(/^Area · /)).toBeVisible();
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(toast(page)).toContainText('Health 2 restored');
    await expect(toast(page)).toContainText('Renamed Health 2: you already have a Health.');
  });

  test('restoring with 8 areas says so and keeps the row', async ({ page }) => {
    await addArea(page, 'Gone');
    await page.goto('/areas');
    await page.getByRole('link', { name: /Gone/ }).click();
    await page.getByRole('button', { name: 'Delete area' }).click();
    await page
      .getByRole('dialog', { name: 'Delete Gone?' })
      .getByRole('button', { name: 'Delete area' })
      .click();
    await expect(toast(page)).toContainText('Gone deleted');
    for (let i = 1; i <= 8; i++) await addArea(page, `Area ${i}`);
    await page.goto('/settings/deleted');
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(toast(page)).toContainText('Gone wasn’t restored');
    await expect(toast(page)).toContainText(
      'You have 8 areas, the most there can be. Delete one, then restore Gone.',
    );
    await expect(page.getByText(/^Area · /)).toBeVisible();
  });
});

test.describe('the area picker', () => {
  test('is hidden while no area exists, and shows No area, the areas and New area', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await expect(page.getByRole('button', { name: /^Area/ })).toHaveCount(0);
    await addArea(page, 'Health');
    await page.goto('/habits/new');
    await page.getByRole('button', { name: /^Area/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Area' });
    await expect(sheet.getByRole('radio', { name: 'No area' })).toBeChecked();
    await expect(sheet.getByRole('radio', { name: 'Health' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'New area' })).toBeVisible();
  });

  test('New area from a habit editor comes back to it with the fields and the area chosen', async ({
    page,
  }) => {
    await addArea(page, 'Health');
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Workout');
    await page.getByRole('button', { name: /^Area/ }).click();
    await page.getByRole('button', { name: 'New area' }).click();
    await expect(page).toHaveURL(/\/areas\/new$/);
    await expect(page.getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/habits/new');
    await page.getByLabel('Name').fill('Craft');
    await page.getByRole('button', { name: 'Create area' }).click();
    await expect(page).toHaveURL(/\/habits\/new$/);
    await expect(page.getByLabel('Name')).toHaveValue('Workout');
    await expect(page.getByRole('button', { name: /^Area/ })).toContainText('Craft');
  });

  test('a goal starts in its first ticked habit’s area until one is picked', async ({ page }) => {
    await addArea(page, 'Health');
    await addArea(page, 'Craft');
    await addHabit(page, 'Workout', 'Craft');
    await page.goto('/goals/new');
    await expect(page.getByRole('button', { name: /^Area/ })).toContainText('No area');
    await page.getByRole('checkbox', { name: /Workout/ }).check();
    await expect(page.getByRole('button', { name: /^Area/ })).toContainText('Craft');
    await page.getByRole('button', { name: /^Area/ }).click();
    await page.getByRole('radio', { name: 'Health' }).click();
    await page.getByRole('checkbox', { name: /Workout/ }).uncheck();
    await expect(page.getByRole('button', { name: /^Area/ })).toContainText('Health');
    await page.getByLabel('Goal', { exact: true }).fill('Get fit');
    await page.getByLabel('Target').fill('10');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.locator('.area-tag').filter({ visible: true }).first()).toContainText(
      'Health',
    );
    await page.goto('/goals');
    await expect(page.getByText('Health · Total · no end date')).toBeVisible();
  });
});

test.describe('rings and the area page', () => {
  test('Today hides the rings with no area, and shows each area’s score as a link', async ({
    page,
  }) => {
    await addHabit(page, 'Workout');
    await expect(page.locator('.rings')).toHaveCount(0);
    await addArea(page, 'Health');
    await addArea(page, 'Craft');
    await addHabit(page, 'Lift', 'Health');
    await page.goto('/');
    const ring = page.getByRole('link', { name: 'Health 0% this week' }).filter({ visible: true });
    await expect(ring).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Craft, nothing due this week' }).filter({ visible: true }),
    ).toBeVisible();
    await page.getByRole('button', { name: /^Lift,/ }).click();
    await expect(
      page.getByRole('link', { name: 'Health 100% this week' }).filter({ visible: true }),
    ).toBeVisible();
    await page
      .getByRole('link', { name: 'Health 100% this week' })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL(/\/areas\/[0-9a-f-]+$/);
  });

  test('the area page shows the score, what makes it up, six weeks and Edit areas @laptop', async ({
    page,
  }) => {
    await addArea(page, 'Health');
    await addHabit(page, 'Lift', 'Health');
    await backdate(page);
    await page.getByRole('button', { name: /^Lift,/ }).click();
    await page
      .getByRole('link', { name: /^Health \d+% this week/ })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveTitle('Health · GritHouse');
    await expect(page.getByText('This week · resets every Monday').first()).toBeVisible();
    await expect(page.getByText('Making up the score')).toBeVisible();
    await expect(page.getByText('1 of 7')).toBeVisible();
    await expect(page.getByText('Last 6 weeks')).toBeVisible();
    await expect(page.locator('.weeks li')).toHaveCount(6);
    await expect(page.locator('.sq.empty').first()).toBeVisible();
    await expectNoAxeViolations(page);
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
    await page.getByRole('link', { name: 'Edit areas' }).click();
    await expect(h1(page, 'Areas')).toBeVisible();
  });

  test('an area with no habits says how to fill it, and a deleted one is not found', async ({
    page,
  }) => {
    await addHabit(page, 'Workout');
    await addArea(page, 'Health');
    await page.goto('/');
    await page
      .getByRole('link', { name: /Health, nothing due this week/ })
      .filter({ visible: true })
      .click();
    await expect(
      page.getByText('No habits in Health yet. Pick Health in a habit’s editor to count it here.'),
    ).toBeVisible();
    await page.getByRole('link', { name: 'All habits' }).click();
    await expect(h1(page, 'Habits')).toBeVisible();
    await page.goto('/areas/0190cccc-0000-7000-8000-000000000000');
    await expect(page.getByText('This area isn’t here.')).toBeVisible();
  });

  test('at 320px and 200% text the rings go two to a row and nothing breaks', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await addArea(page, 'Health');
    await addArea(page, 'Craft and code');
    await addHabit(page, 'Lift', 'Health');
    await page.goto('/');
    await largeText(page);
    const rings = page.locator('.rings').filter({ visible: true });
    await expect(rings).toBeVisible();
    const cols = await rings.evaluate(
      (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
    );
    expect(cols).toBe(2);
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
    await page.goto('/areas');
    await largeText(page);
    await expectNoHorizontalOverflow(page);
    expect(await splitWords(page)).toEqual([]);
  });
});

test.describe('streak freezes', () => {
  async function setup(page: Page) {
    await addHabit(page, 'Workout');
    await backdate(page);
    await putFreezes(page, [
      { kind: 'earned', covers: '2026-11-23' },
      { kind: 'earned', covers: '2026-11-30' },
    ]);
    await page.goto('/');
  }

  test('Today offers a freeze for a missed day, the sheet names the habits, and Use covers it @laptop', async ({
    page,
  }) => {
    await setup(page);
    await expect(page.getByText('2 freezes').first()).toBeVisible();
    await expect(page.getByText('Earn one for each perfect week, up to 3.').first()).toBeVisible();
    await expect(
      page.getByText('Saturday had habits left to do. A freeze can cover it. You have 2.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Use one' }).click();
    const sheet = page.getByRole('dialog', { name: 'Use a freeze on Saturday?' });
    await expect(sheet).toContainText('2 freezes left');
    await expect(sheet).toContainText('Workout');
    await expect(sheet).toContainText(
      'Nothing is marked done. Your XP, goals and Results stay as they are.',
    );
    await expectNoAxeViolations(page);
    await sheet.getByRole('button', { name: 'Use 1 freeze' }).click();
    await expect(toast(page)).toContainText('Saturday is covered');
    await expect(toast(page)).toContainText('1 freeze left');
    const events = await readTable<{ kind: string; covers_date: string }>(page, 'freeze_event');
    expect(events.filter((e) => e.kind === 'spent').map((e) => e.covers_date)).toEqual([
      '2026-12-05',
    ]);
    await expect(
      page.getByRole('button', { name: /^Sat 5 December, 0 of 1 done, covered by a freeze/ }),
    ).toBeVisible();
  });

  test('Undo gives the freeze back and the day can be covered again', async ({ page }) => {
    await setup(page);
    await page.getByRole('button', { name: 'Use one' }).click();
    await page.getByRole('button', { name: 'Use 1 freeze' }).click();
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('2 freezes').first()).toBeVisible();
    await expect(
      page.getByText('Saturday had habits left to do. A freeze can cover it. You have 2.'),
    ).toBeVisible();
    const kinds = (await readTable<{ kind: string }>(page, 'freeze_event'))
      .map((e) => e.kind)
      .sort();
    expect(kinds).toEqual(['earned', 'earned', 'spent', 'unspent']);
  });

  test('the × hides the day on this device and the next day is offered', async ({ page }) => {
    await setup(page);
    await page.getByRole('button', { name: 'Not now' }).click();
    await expect(
      page.getByText('Friday had habits left to do. A freeze can cover it. You have 2.'),
    ).toBeVisible();
  });

  test('“Log Saturday as done instead” goes to that day', async ({ page }) => {
    await setup(page);
    await page.getByRole('button', { name: 'Use one' }).click();
    await page.getByRole('button', { name: 'Log Saturday as done instead' }).click();
    await expect(page.getByText(/Logging for/)).toBeVisible();
  });

  test('a covered day shows its banner, and Results says so', async ({ page }) => {
    await setup(page);
    await putFreezes(page, [{ kind: 'spent', covers: '2026-12-04' }]);
    await page.goto('/');
    await page.getByRole('button', { name: /^Fri 4 December/ }).click();
    await expect(page.getByText('Friday is covered by a freeze.')).toBeVisible();
    await openLow(page, 'Results');
    await expect(page.getByText('Fri 4 Dec was covered by a freeze.')).toBeVisible();
  });

  test('freezes spent beyond the balance are given back with a banner', async ({ page }) => {
    await addHabit(page, 'Workout');
    await backdate(page);
    await putFreezes(page, [
      { kind: 'earned', covers: '2026-11-30' },
      { kind: 'spent', covers: '2026-12-03' },
      { kind: 'spent', covers: '2026-12-04' },
    ]);
    await page.goto('/');
    await expect(
      page.getByText(
        'Your freeze balance changed after syncing. One freeze spent on Fri was undone.',
      ),
    ).toBeVisible();
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await expect(page.getByText(/freeze balance changed/)).toHaveCount(0);
  });

  test('a perfect last week earns a freeze once, with its toast', async ({ page }) => {
    await addHabit(page, 'Workout');
    await backdate(page);
    await perfectLastWeek(page);
    await page.goto('/');
    await expect(toast(page)).toContainText('You earned a freeze');
    await expect(toast(page)).toContainText('Last week was perfect. You have 1.');
    await expect(page.getByText('1 freeze', { exact: true }).first()).toBeVisible();
    const earned = (
      await readTable<{ kind: string; covers_date: string }>(page, 'freeze_event')
    ).filter((e) => e.kind === 'earned');
    expect(earned.map((e) => e.covers_date)).toEqual(['2026-11-23']);
    await page.goto('/');
    await expect(page.getByText('1 freeze', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('You earned a freeze')).toHaveCount(0);
    expect(await readTable(page, 'freeze_event')).toHaveLength(1);
  });

  test('at three freezes a perfect week says they are full and writes nothing', async ({
    page,
  }) => {
    await addHabit(page, 'Workout');
    await backdate(page);
    await perfectLastWeek(page);
    await putFreezes(page, [
      { kind: 'earned', covers: '2026-11-02' },
      { kind: 'earned', covers: '2026-11-09' },
      { kind: 'earned', covers: '2026-11-16' },
    ]);
    await page.goto('/');
    await expect(toast(page)).toContainText('Last week was perfect');
    await expect(toast(page)).toContainText('Your freezes are full: you have 3.');
    expect(await readTable(page, 'freeze_event')).toHaveLength(3);
  });

  test('the picker at 8 areas ends with a plain line instead of New area', async ({ page }) => {
    for (let i = 1; i <= 8; i++) await addArea(page, `Area ${i}`);
    await page.goto('/habits/new');
    await page.getByRole('button', { name: /^Area/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Area' });
    await expect(sheet.getByText('You have 8 areas, the most there can be.')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'New area' })).toHaveCount(0);
  });
});
