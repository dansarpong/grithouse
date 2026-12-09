import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const row = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: new RegExp(`^${name},`) });
const settle = (page: Page) => page.waitForTimeout(300);

async function addHabit(page: Page, name: string, { weekly = 0 } = {}) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (weekly) {
    await page.getByRole('button', { name: 'Times a week' }).click();
    for (let n = 3; n > weekly; n--) await page.getByRole('button', { name: 'Fewer' }).click();
  } else {
    await page.getByRole('button', { name: 'Daily', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function addGoal(
  page: Page,
  {
    name,
    type = 'Total',
    target = '48',
    unit = '',
    ends = '',
    habit = '',
  }: {
    name: string;
    type?: 'Total' | 'Consistency';
    target?: string;
    unit?: string;
    ends?: string;
    habit?: string;
  },
) {
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill(name);
  if (type === 'Consistency')
    await page.getByRole('button', { name: 'Consistency', exact: true }).click();
  await page.getByLabel('Target').fill(target);
  if (unit) await page.getByLabel('Unit').fill(unit);
  if (ends) await page.getByLabel('Ends').fill(ends);
  if (habit) await page.getByRole('checkbox', { name: new RegExp(habit) }).check();
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByRole('heading', { name }).first()).toBeVisible();
}

const goalIdOf = async (page: Page, name: string) =>
  (await readTable<{ id: string; name: string }>(page, 'goal')).find((g) => g.name === name)!.id;

test.describe('Goals list and editor', () => {
  test('starts empty, creates a total goal and shows it @laptop', async ({ page }) => {
    await page.goto('/goals');
    await expect(page).toHaveTitle('Goals · GritHouse');
    await expect(page.getByText('A goal gives your habits somewhere to go.')).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('link', { name: 'Create a goal' }).click();
    await expect(page).toHaveTitle('New goal · GritHouse');
    await expect(page.getByText('Optional. Empty: it counts from now.')).toBeVisible();
    await expect(page.getByText('Optional. Empty: no end date.')).toBeVisible();
    await expect(page.getByText('How many ticks in all, from every habit above.')).toBeVisible();
    await expect(page.getByText('No habits yet.').filter({ visible: true })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.getByLabel('Goal', { exact: true }).fill('Get fit by March');
    await page.getByLabel('Target').fill('48');
    await page.getByLabel('Unit').fill('workouts');
    await page.getByLabel('Ends').fill('2027-02-28');
    await page.getByRole('button', { name: 'Create goal' }).click();

    await expect(page.getByRole('heading', { name: 'Get fit by March' }).first()).toBeVisible();
    await expect(page).toHaveTitle('Get fit by March · GritHouse');
    await expect(page.getByText('Each tick adds 1. Ends Sunday 28 February 2027.')).toBeVisible();
    await expect(page.locator('.gd-big .of')).toHaveText('/ 48 workouts');
    await expect(page.getByText('Weeks left').filter({ visible: true })).toBeVisible();
    await expect(
      page.getByText('No habits feed this yet.').filter({ visible: true }),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a half-typed date is its own field error and never stores no date @laptop', async ({
    page,
  }) => {
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Get fit by March');
    await page.getByLabel('Target').fill('48');
    const unfinished = 'Finish the date, or clear it.';
    for (const label of ['Starts', 'Ends']) {
      await page.getByLabel(label).focus();
      await page.keyboard.type('05');
      await page.getByRole('button', { name: 'Create goal' }).click();
      await expect(page.getByText(unfinished), label).toHaveCount(1);
      await expect(page.getByLabel(label), label).toBeFocused();
      await expect(page.getByLabel(label)).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByText('couldn’t be saved on this device')).toHaveCount(0);
      await page.getByLabel(label).focus();
      await page.keyboard.press('Control+A');
      await page.keyboard.press('Backspace');
      await page.getByLabel(label).evaluate((el: HTMLInputElement) => (el.value = ''));
    }
    expect(await readTable(page, 'goal')).toHaveLength(0);
  });

  test('a date outside 2000 to 9999 is a field error, never the save-failed banner', async ({
    page,
  }) => {
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Get fit by March');
    await page.getByLabel('Target').fill('48');
    const setDate = (label: string, value: string) =>
      page.getByLabel(label).evaluate((el: HTMLInputElement, v) => {
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
    const msg = 'Enter a date from 2000 to 9999.';
    for (const bad of ['1999-12-31', '0026-01-01', '12026-01-01', '275760-01-01']) {
      await setDate('Starts', bad);
      await setDate('Ends', '');
      await page.getByRole('button', { name: 'Create goal' }).click();
      await expect(page.getByText(msg), bad).toHaveCount(1);
      await expect(page.getByLabel('Starts'), bad).toBeFocused();
      await expect(page.getByText('couldn’t be saved on this device'), bad).toHaveCount(0);
      await setDate('Starts', '');
      await setDate('Ends', bad);
      await page.getByRole('button', { name: 'Create goal' }).click();
      await expect(page.getByText(msg), bad).toHaveCount(1);
      await expect(page.getByLabel('Ends'), bad).toBeFocused();
    }
    await setDate('Starts', '0026-01-01');
    await setDate('Ends', '0025-01-01');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText(msg)).toHaveCount(2);
    await expect(page.getByText('The end can’t be before the start.')).toHaveCount(0);
    await page.getByLabel('Starts').fill('2026-12-10');
    await page.getByLabel('Ends').fill('2026-12-01');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('The end can’t be before the start.')).toBeVisible();
    await expect(page.getByLabel('Ends')).toBeFocused();
  });

  test('validates on Save and clears each error on edit', async ({ page }) => {
    await page.goto('/goals/new');
    await page.getByLabel('Target').fill('2.5');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Give the goal a name, like “Get fit by March”.')).toBeVisible();
    await expect(page.getByText('Enter a whole number from 1 to 1,000,000.')).toBeVisible();
    await expect(page.getByLabel('Goal', { exact: true })).toBeFocused();
    await expectNoAxeViolations(page);
    await page.getByLabel('Goal', { exact: true }).fill('x');
    await expect(page.getByText('Give the goal a name, like “Get fit by March”.')).toHaveCount(0);
    await page.getByLabel('Goal', { exact: true }).fill('x'.repeat(201));
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Keep the name to 200 characters.')).toBeVisible();
    await page.getByLabel('Goal', { exact: true }).fill('Ok');
    await page.getByLabel('Target').fill('5');
    await page.getByLabel('Starts').fill('2026-12-01');
    await page.getByLabel('Ends').fill('2026-11-01');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('The end can’t be before the start.')).toBeVisible();
    await expect(page.getByLabel('Ends')).toBeFocused();
    await page.getByLabel('Ends').fill('2026-12-31');
    await expect(page.getByText('The end can’t be before the start.')).toHaveCount(0);
  });

  test('edits a goal and locks its type once something has counted', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout' });
    await page.getByRole('link', { name: 'Edit goal' }).click();
    await expect(page).toHaveTitle('Edit goal · GritHouse');
    await expect(page.getByText('Locked once something has counted.')).toHaveCount(0);
    await page.getByLabel('Goal', { exact: true }).fill('Get fit by April');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { name: 'Get fit by April' }).first()).toBeVisible();

    await page.goto('/');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('+1 → Get fit by April · 1/48');
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by April')}/edit`);
    await expect(page.getByText('Locked once something has counted.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Consistency', exact: true })).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('lists Active, Achieved and Dropped with their empty lines', async ({ page }) => {
    await addGoal(page, { name: 'Get fit by March' });
    await page.goto('/goals');
    await expect(page.getByRole('button', { name: 'Active · 1' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Achieved · 0' })).toBeVisible();
    await page.getByRole('button', { name: 'Achieved · 0' }).click();
    await expect(page.getByText('Nothing achieved yet.')).toBeVisible();
    await page.getByRole('button', { name: 'Dropped · 0' }).click();
    await expect(page.getByText('Nothing dropped.')).toBeVisible();
    await expect(
      page.getByText('Goals you drop stay here, and you can reopen them.'),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('Linking', () => {
  test('links from the habit editor and the tick shows its effect @laptop', async ({ page }) => {
    await addGoal(page, { name: 'Get fit by March', unit: 'workouts' });
    await addHabit(page, 'Workout');
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Stretch');
    await expect(
      page.getByText('A goal counts this habit’s ticks from the day you link it.').filter({
        visible: true,
      }),
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /Get fit by March/ }).check();
    await page.getByRole('button', { name: 'Save habit' }).click();

    await expect(page.getByText('Get fit by March').first()).toBeVisible();
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('+1 → Get fit by March · 1/48');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(
      page.locator('.goal-line').filter({ hasText: 'Get fit by March' }).first(),
    ).toContainText('1/48');
    await expect(row(page, 'Workout')).toBeVisible();
    await expect(page.getByText('Not counting towards anything')).toBeVisible();
  });

  test('links from the chip, and each tick says what moved', async ({ page }) => {
    await addGoal(page, { name: 'Get fit by March' });
    await addHabit(page, 'Workout');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('Not counting towards a goal yet');
    await row(page, 'Workout').click();
    await page.getByRole('button', { name: 'Link to goal' }).click();
    const sheet = page.getByRole('dialog', { name: 'Link “Workout”' });
    await expect(sheet.getByRole('button', { name: 'Link goals' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Link goals' }).click();
    await expect(sheet.getByText('Pick a goal to link, or tap Not now.')).toBeVisible();
    await expect(
      sheet.getByText(
        'Counts from today. Ticks from earlier days don’t count towards a newly linked goal.',
      ),
    ).toBeVisible();
    await expectNoAxeViolations(page);
    await sheet.getByRole('checkbox', { name: /Get fit by March/ }).check();
    await sheet.getByRole('button', { name: 'Link 1 goal' }).click();
    await expect(sheet).toBeHidden();
    await expect(
      page.locator('.goal-line').filter({ hasText: 'Get fit by March' }).first(),
    ).toBeVisible();
    // The link counts from today: today's tick (made before the link) is the same day, so it counts.
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('+1 → Get fit by March');
  });

  test('says there is no goal to link, and "Set a goal first" opens the editor', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Set a goal first' })).toBeVisible();
    await addHabit(page, 'Workout');
    await page.getByRole('button', { name: 'Link to goal' }).click();
    const sheet = page.getByRole('dialog', { name: 'Link “Workout”' });
    await expect(sheet.getByText('No goals yet.')).toBeVisible();
    await expect(
      sheet.getByText('Make one and this habit will count towards it from today.'),
    ).toBeVisible();
    await sheet.getByRole('button', { name: 'New goal' }).click();
    await expect(page).toHaveTitle('New goal · GritHouse');
    await expect(page.getByRole('checkbox', { name: /Workout/ })).toBeChecked();
  });

  test('links habits from a goal page', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March' });
    await page.getByRole('button', { name: 'Link a habit' }).click();
    const sheet = page.getByRole('dialog', { name: 'Link habits to “Get fit by March”' });
    await sheet.getByRole('button', { name: 'Link habits' }).click();
    await expect(sheet.getByText('Pick a habit to link, or tap Not now.')).toBeVisible();
    await sheet.getByRole('checkbox', { name: /Workout/ }).check();
    await sheet.getByRole('button', { name: 'Link 1 habit' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('link', { name: /Workout/ })).toBeVisible();
  });
});

test.describe('Progress', () => {
  test('a total goal counts each ticked day and lists what moved it', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout', target: '2' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by March')}`);
    await expect(page.getByText('In progress')).toBeVisible();
    await expect(page.locator('.gd-big .big')).toHaveText('1');
    await expect(page.getByText('Each tick adds 1.')).toBeVisible();
    await expect(page.getByText('What moved it')).toBeVisible();
    await expect(page.locator('.moved-row')).toHaveCount(1);
    await expect(page.locator('.moved-row')).toContainText('Workout');
    await expect(page.locator('.moved-row')).toContainText('+1 → 1');
  });

  test('a back-dated tick before the link does not count', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-30T10:00:00Z'));
    await addHabit(page, 'Workout', { weekly: 3 });
    await page.clock.setFixedTime(FIXED_NOW);
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout' });
    await page.goto('/');
    await page.getByRole('button', { name: /^Sat 5 December/ }).click();
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('Workout done for Saturday');
    await expect(toast(page)).toContainText('1 of 3 this week');
    await page.getByRole('button', { name: 'Back to today' }).click();
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('+1 → Get fit by March · 1/48');
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by March')}`);
    await expect(page.locator('.gd-big .big')).toHaveText('1');
  });

  test('a consistency goal counts a week once, and names the weeks', async ({ page }) => {
    await addHabit(page, 'Code', { weekly: 1 });
    await addHabit(page, 'Read', { weekly: 1 });
    await addGoal(page, { name: 'Ship it', type: 'Consistency', target: '4', habit: 'Code' });
    await page.goto(`/goals/${await goalIdOf(page, 'Ship it')}/edit`);
    await page.getByRole('checkbox', { name: /Read/ }).filter({ visible: true }).check();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { name: 'Ship it' }).first()).toBeVisible();
    await expect(
      page.getByText('A week counts when Code or Read hits its weekly target.'),
    ).toBeVisible();

    await page.goto('/');
    await row(page, 'Code').click();
    await expect(toast(page)).toContainText('Weekly target hit');
    await expect(toast(page)).toContainText('Code → Ship it · 1/4 wks');
    await row(page, 'Read').click();
    // The second tick reaches level 2: its toast waits until the Level-up screen closes.
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(toast(page)).toContainText('Ship it · this week already counts · 1/4 wks');
    await page.goto(`/goals/${await goalIdOf(page, 'Ship it')}`);
    await expect(page.locator('.gd-big .big')).toHaveText('1');
    await expect(page.locator('.gd-big .of')).toHaveText('/ 4 weeks');
    await expect(page.getByRole('img', { name: /1 of 4 weeks counted so far/ })).toBeVisible();
    await expect(page.getByText('Spare weeks')).toHaveCount(0);
    await expect(page.locator('.moved-row')).toContainText('w/c 30 Nov');
    await expect(toast(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Drop this goal' }).scrollIntoViewIfNeeded();
    await expectNoAxeViolations(page);
  });

  test('reaching the target offers Mark achieved and never changes the status itself', async ({
    page,
  }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'One and done', habit: 'Workout', target: '1' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('Target reached');
    await expect(toast(page)).toContainText('+1 → One and done · 1/1');
    await page.goto(`/goals/${await goalIdOf(page, 'One and done')}`);
    await expect(page.getByText('You’ve reached your target of 1 tick.')).toBeVisible();
    await expect(page.getByText('In progress')).toBeVisible();
  });
});

test.describe('Goal page banners', () => {
  test('one Mark achieved while the target banner shows @laptop', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'One and done', habit: 'Workout', target: '1' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('Target reached');
    await page.goto(`/goals/${await goalIdOf(page, 'One and done')}`);
    await expect(page.getByText('You’ve reached your target of 1 tick.')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Mark achieved' }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('link', { name: 'Edit goal' }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: 'Drop this goal' }).filter({ visible: true }),
    ).toHaveCount(1);
  });

  test('a goal whose end is before its start shows the dates banner, not the facts @laptop', async ({
    page,
  }) => {
    await addGoal(page, { name: 'Get fit by March', ends: '2027-03-01' });
    const id = await goalIdOf(page, 'Get fit by March');
    await page.evaluate(
      ({ name }) =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open(name);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('goal', 'readwrite');
            const store = tx.objectStore('goal');
            const all = store.getAll();
            all.onsuccess = () => {
              for (const g of all.result)
                store.put({ ...g, starts_on: '2027-02-01', ends_on: '2027-01-01' });
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
      { name: 'grithouse-0190aaaa-0000-7000-8000-0000000000aa' },
    );
    await page.goto(`/goals/${id}`);
    await expect(
      page.getByText(
        'This goal ends before it starts, so nothing counts towards it. Fix the dates to start counting.',
      ),
    ).toBeVisible();
    await expect(page.getByText('Pace needed')).toHaveCount(0);
    await expect(page.getByText('Starts in')).toHaveCount(0);
    await expect(page.getByText('Lasts')).toHaveCount(0);
    await expect(
      page.getByRole('link', { name: 'Edit goal' }).filter({ visible: true }),
    ).toHaveCount(1);
    await expect(
      page.getByRole('button', { name: 'Drop this goal' }).filter({ visible: true }),
    ).toHaveCount(1);
    await expectNoAxeViolations(page);
    await expect(
      page.getByText('No habits feed this yet.').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Link one now; its ticks count once the dates are fixed.'),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Link a habit' }).filter({ visible: true }),
    ).toBeVisible();
    const empties = await page
      .locator('.gd-actions')
      .evaluateAll((els) => els.filter((e) => e.children.length === 0).length);
    expect(empties).toBe(0);
    const alone = page.locator('.gd-actions.inline').filter({ visible: true });
    if (await alone.count()) {
      const row = (await alone.boundingBox())!;
      const drop = (await alone.getByRole('button', { name: 'Drop this goal' }).boundingBox())!;
      expect(Math.abs(drop.x - row.x)).toBeLessThanOrEqual(1);
    }
    await page.getByRole('link', { name: 'Edit goal' }).filter({ visible: true }).click();
    await expect(page.getByText('The end can’t be before the start.')).toBeVisible();
    await page.getByLabel('Starts').fill('2026-12-01');
    await expect(page.getByText('The end can’t be before the start.')).toHaveCount(0);
  });

  test('a linked habit on an inverted goal reads Not counting @laptop', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout', ends: '2027-03-01' });
    const id = await goalIdOf(page, 'Get fit by March');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('grithouse-0190aaaa-0000-7000-8000-0000000000aa');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('goal', 'readwrite');
            const store = tx.objectStore('goal');
            const all = store.getAll();
            all.onsuccess = () => {
              for (const g of all.result)
                store.put({ ...g, starts_on: '2027-02-01', ends_on: '2027-01-01' });
            };
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await page.goto(`/goals/${id}`);
    const fed = page
      .locator('.habit-link')
      .filter({ hasText: 'Workout' })
      .filter({ visible: true });
    await expect(fed).toContainText('Not counting');
  });
});

test.describe('Fed by figure', () => {
  test('a week cut short with no due day left reads Counts from next week @laptop', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Gym');
    await page.getByRole('button', { name: 'Set days' }).click();
    const days = page.getByRole('group', { name: 'Days' });
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      const b = days.getByRole('button', { name: d });
      const on = (await b.getAttribute('aria-pressed')) === 'true';
      if (on !== (d === 'Mon' || d === 'Wed')) await b.click();
    }
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await addGoal(page, { name: 'Gym weeks', type: 'Consistency', target: '8', habit: 'Gym' });
    await page.goto(`/goals/${await goalIdOf(page, 'Gym weeks')}`);
    const fed = page.locator('.habit-link').filter({ hasText: 'Gym' }).filter({ visible: true });
    await expect(fed).toContainText('Counts from next week');
    await expect(fed).not.toContainText('0 of 0');
  });
});

test.describe('Goal page at normal text size', () => {
  test('a moved row stays on one line and the chart keeps its dates @laptop', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout', unit: 'workouts' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('+1');
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by March')}`);
    const moved = page.locator('.moved-row').filter({ visible: true }).first();
    await expect(moved).toBeVisible();
    const tops = await moved.evaluate((el) =>
      [...el.children].map((c) => c.getBoundingClientRect().top),
    );
    expect(Math.max(...tops) - Math.min(...tops)).toBeLessThan(4);
    const labels = page.locator('.wc-labels span').filter({ visible: true });
    const chartEm = await page
      .locator('.wc-labels')
      .filter({ visible: true })
      .evaluate(
        (el) =>
          el.getBoundingClientRect().width /
          parseFloat(getComputedStyle(document.documentElement).fontSize),
      );
    const wide = chartEm >= 19;
    await expect(labels.filter({ hasText: '23 Nov' })).toHaveCount(wide ? 1 : 0);
    const last = labels.filter({ hasText: 'This' });
    const chart = page.locator('.wc-labels').filter({ visible: true });
    const [l, c] = await Promise.all([last.boundingBox(), chart.boundingBox()]);
    expect(l!.x + l!.width).toBeLessThanOrEqual(c!.x + c!.width + 0.5);
    expect(l!.x + l!.width).toBeGreaterThanOrEqual(c!.x + c!.width - 0.5);
  });
});

test.describe('Per-week chart labels', () => {
  const noOverlap = async (page: Page, size: string) => {
    const boxes = await page.locator('.wc-labels span').evaluateAll((spans) =>
      spans
        .filter(
          (s) =>
            (s.textContent ?? '').trim() &&
            getComputedStyle(s).display !== 'none' &&
            getComputedStyle(s).visibility !== 'hidden',
        )
        .map((s) => {
          const r = document.createRange();
          r.selectNodeContents(s);
          const b = r.getBoundingClientRect();
          return { t: (s.textContent ?? '').trim(), l: b.left, r: b.right };
        }),
    );
    expect(boxes.length, size).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < boxes.length; i++)
      expect(boxes[i - 1]!.r, `${boxes[i - 1]!.t} / ${boxes[i]!.t} at ${size}`).toBeLessThanOrEqual(
        boxes[i]!.l + 0.5,
      );
  };

  test('never overlap in the laptop pane, at 100% or 200% @laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout', unit: 'workouts' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('+1');
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by March')}`);
    await expect(page.locator('.wc-labels')).toBeVisible();
    await noOverlap(page, '100%');
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    await settle(page);
    await noOverlap(page, '200%');
  });
});

test.describe('Achieve, drop, reopen and delete', () => {
  test('moves a goal through its statuses and back from Recently deleted', async ({ page }) => {
    await addHabit(page, 'Workout');
    await addGoal(page, { name: 'Read 12 books' });
    await addGoal(page, { name: 'Get fit by March', habit: 'Workout' });
    await page.goto('/');
    await row(page, 'Workout').click();
    await page.goto(`/goals/${await goalIdOf(page, 'Get fit by March')}`);

    await page.getByRole('button', { name: 'Mark achieved' }).click();
    await expect(toast(page)).toContainText('Get fit by March achieved');
    await expect(toast(page)).toContainText('Find it under Achieved');
    await expect(page.getByText('Achieved Sunday 6 December 2026, at 1 of 48.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Edit goal' })).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByRole('button', { name: 'Mark achieved' })).toBeVisible();

    await page.getByRole('button', { name: 'Drop this goal' }).click();
    await expect(toast(page)).toContainText('Get fit by March dropped');
    await expect(page.getByText('Dropped Sunday 6 December 2026, at 1 of 48.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete goal' })).toBeVisible();
    await page.getByRole('button', { name: 'Reopen goal' }).click();
    await expect(toast(page)).toContainText('Get fit by March reopened');
    await expect(toast(page)).toContainText('Back under Active');
    await expect(page.getByRole('button', { name: 'Delete goal' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Drop this goal' }).click();
    await expect(toast(page)).toContainText('dropped');
    await page.getByRole('button', { name: 'Delete goal' }).click();
    await expect(toast(page)).toContainText('Get fit by March deleted');
    await expect(toast(page)).toContainText('Restore it from Recently deleted within 30 days');
    await expect(page.getByRole('heading', { level: 1, name: 'Goals' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Dropped · 0' })).toBeVisible();

    await page.goto('/settings/deleted');
    await expect(page.getByText(/Goal · deleted Sun 6 Dec · 30 days left/)).toBeVisible();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Restore' }).click();
    await expect(toast(page)).toContainText('Get fit by March restored');
    await expect(toast(page)).toContainText('Back in Goals, dropped');
    await page.goto('/goals');
    await page.getByRole('button', { name: 'Dropped · 1' }).click();
    await expect(page.getByRole('link', { name: /Get fit by March/ })).toBeVisible();
  });

  test('says a goal is not here for an unknown id', async ({ page }) => {
    await page.goto('/goals/0190aaaa-0000-7000-8000-0000000000bb');
    await expect(page.getByRole('heading', { name: 'This goal isn’t here.' })).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
    await expect(page.getByRole('link', { name: 'Go to Goals' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Recently deleted' })).toHaveCount(0);
    await expect(
      page.getByText('It may have been deleted for good, or it belongs to another account.'),
    ).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('Laptop layout @laptop', () => {
  test('lists goals beside the open goal, with Help in the pane', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await addGoal(page, { name: 'Get fit by March' });
    await addGoal(page, { name: 'Read 12 books', ends: '2027-12-31' });
    await page.goto('/goals');
    await expect(page.getByRole('heading', { level: 1, name: 'Goals' })).toBeVisible();
    const pane = page.getByRole('region', { name: /./ }).filter({ has: page.locator('.gd-big') });
    await expect(pane).toBeVisible();
    await expect(page.getByLabel('Help').filter({ visible: true })).toHaveCount(1);
    const list = (await page.locator('.goal-list').boundingBox())!;
    const paneBox = (await pane.boundingBox())!;
    expect(paneBox.x).toBeGreaterThan(list.x + list.width - 1);
    await expectNoAxeViolations(page);
    await page
      .getByRole('link', { name: /Get fit by March/ })
      .first()
      .click();
    await expect(page.locator('.pane-title')).toHaveText('Get fit by March');
  });

  test('deleting a dropped goal opens its neighbour and focuses it, then the filter', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    for (const name of ['Alpha goal', 'Beta goal', 'Gamma goal']) {
      await addGoal(page, { name });
      await page.getByRole('button', { name: 'Drop this goal' }).click();
      await expect(toast(page)).toContainText('dropped');
    }
    await addGoal(page, { name: 'Still going' });
    await page.goto('/goals');
    await page.getByRole('button', { name: 'Dropped · 3' }).click();
    await page.getByRole('link', { name: /Beta goal/ }).click();
    await expect(page.locator('.pane-title')).toHaveText('Beta goal');
    // Dropped newest first: Gamma, Beta, Alpha.

    await page.getByRole('button', { name: 'Delete goal' }).click();
    await expect(toast(page)).toContainText('Beta goal deleted');
    await expect(page.locator('.pane-title')).toHaveText('Alpha goal');
    const alpha = page.getByRole('link', { name: /Alpha goal/ });
    await expect(alpha).toBeFocused();
    await expect(alpha).toHaveAttribute('aria-current', 'true');

    await page.getByRole('button', { name: 'Delete goal' }).click();
    await expect(page.locator('.pane-title')).toHaveText('Gamma goal');
    await expect(page.getByRole('link', { name: /Gamma goal/ })).toBeFocused();

    await page.getByRole('button', { name: 'Delete goal' }).click();
    await expect(page.getByRole('button', { name: 'Dropped · 0' })).toBeFocused();
    await expect(page.getByText('Nothing dropped.')).toBeVisible();
    await expect(page.locator('.pane-title')).toHaveCount(0);
    await expect(page.getByLabel('Help').filter({ visible: true })).toHaveCount(1);
    const help = (await page.getByLabel('Help').filter({ visible: true }).boundingBox())!;
    expect(help.x).toBeGreaterThan(900);

    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('.pane-title')).toHaveText('Gamma goal');
  });

  test('with no goals the title rule and Help span the main area, with one New goal control', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/goals');
    await expect(page.locator('.example-goal')).toHaveCount(0);
    const help = (await page.getByLabel('Help').filter({ visible: true }).boundingBox())!;
    expect(help.x).toBeGreaterThan(900);
    await addGoal(page, { name: 'Get fit by March' });
    await page.goto('/goals');
    await expect(page.getByRole('link', { name: 'New goal' })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'New goal' })).toBeVisible();
  });

  test('the link panel is modal on a laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await addGoal(page, { name: 'Get fit by March' });
    await addHabit(page, 'Workout');
    await page.getByRole('button', { name: 'Link to goal' }).click();
    const dialog = page.getByRole('dialog', { name: 'Link “Workout”' });
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(page.locator('.scrim')).toBeVisible();
    await settle(page);
    const box = (await dialog.boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(401);
    await expectNoAxeViolations(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expectNoHorizontalOverflow(page);
  });
});
