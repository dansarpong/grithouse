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

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
const settle = (page: Page) => page.waitForTimeout(300);
const kindOf = (page: Page, name: string | RegExp) =>
  page.getByRole('radiogroup', { name: 'How it counts' }).getByRole('radio', { name });

async function addAmountHabit(page: Page, name: string, target: string, unit: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'An amount' }).click();
  await page.getByLabel('Target per day').fill(target);
  await page.getByLabel('Unit').fill(unit);
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function addTickHabit(page: Page, name: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function newGoal(page: Page, type: string | RegExp, name: string) {
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill(name);
  await kindOf(page, type).click();
}

const axeAtBottom = async (page: Page) => {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expectNoAxeViolations(page);
};

test.describe('Amount habits (M11)', () => {
  test('the habit editor asks for a target and a unit, and refuses a bad one @laptop', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Water');
    await page.getByRole('button', { name: 'An amount' }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(
      page.getByText('Type how many.').or(page.locator('.field-error')).first(),
    ).toBeVisible();
    await expect(page).toHaveURL(/habits\/new/);
    await expectNoAxeViolations(page);
    await page.getByLabel('Target per day').fill('8');
    await page.getByLabel('Unit').fill('glasses');
    await expect(page.getByText('Done at 8 glasses, every day.')).toBeVisible();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.locator('.when', { hasText: '8 glasses a day' })).toBeVisible();
  });

  test('taps add one, the count opens the Log sheet, and the day is done at its target @laptop', async ({
    page,
  }) => {
    await addAmountHabit(page, 'Water', '3', 'glasses');
    const add = page.getByRole('button', { name: 'Add 1 to Water' });
    await add.click();
    await expect(
      page.getByRole('button', { name: '1 of 3 glasses today. Log an amount' }),
    ).toBeVisible();
    await expect(toast(page)).toContainText('Water · 1 of 3 glasses today');
    await add.click();
    await add.click();
    await expect(
      page.getByRole('button', { name: '3 of 3 glasses today. Log an amount' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /^Water, 3 of 3 glasses today, done/ }),
    ).toHaveCount(0);

    await page.getByRole('button', { name: '3 of 3 glasses today. Log an amount' }).click();
    const sheet = page.getByRole('dialog', { name: 'Log Water' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Today so far: 3 of 3 glasses.')).toBeVisible();
    await sheet.locator('button[type=submit]').click();
    await expect(sheet.getByText('Type how many glasses.')).toBeVisible();
    await sheet.getByLabel('glasses', { exact: true }).fill('2');
    await sheet.getByRole('button', { name: 'Add 2', exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: '5 of 3 glasses today. Log an amount' }),
    ).toBeVisible();

    await page.getByRole('button', { name: '5 of 3 glasses today. Log an amount' }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByLabel('glasses', { exact: true }).fill('9');
    await page.getByRole('button', { name: 'Remove 9', exact: true }).click();
    await expect(page.getByText('You’ve logged 5 today, so you can remove up to 5.')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('a goal counts every tap of an amount habit and never a part-way day for a Total goal @laptop', async ({
    page,
  }) => {
    await addAmountHabit(page, 'Water', '4', 'glasses');
    await newGoal(page, /^Amount/, 'Drink 100 glasses');
    await expect(page.getByRole('checkbox', { name: /Water/ })).toBeDisabled();
    await expect(page.getByText('Type the unit above first.')).toBeVisible();
    await page.locator('#ge-unit').fill('glasses');
    await expect(page.getByRole('checkbox', { name: /Water/ })).toBeEnabled();
    await page.getByRole('checkbox', { name: /Water/ }).check();
    await page.getByLabel('Target').fill('100');
    await expect(page.locator('#ge-target-u')).toHaveText('glasses');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.locator('.gd-big .of')).toHaveText('/ 100 glasses');

    await page.goto('/');
    await page.getByRole('button', { name: 'Add 1 to Water' }).click();
    await expect(toast(page)).toContainText('+1 → Drink 100 glasses · 1/100');
    await page.getByRole('button', { name: 'Add 1 to Water' }).click();
    await expect(toast(page)).toContainText('+2 → Drink 100 glasses · 2/100');
    await page.goto('/goals');
    await page
      .getByRole('link', { name: /Drink 100 glasses/ })
      .first()
      .click();
    await expect(page.locator('.gd-big .big')).toHaveText('2');
    await expect(page.getByText('+2 → 2')).toBeVisible();
    await axeAtBottom(page);
  });
});

test.describe('Goal types (M11)', () => {
  test('the editor is one radio list and the fields follow the type @laptop', async ({ page }) => {
    await addTickHabit(page, 'Read');
    await addAmountHabit(page, 'Meditate', '20', 'min');
    await page.goto('/goals/new');
    await expect(page.getByRole('radio')).toHaveCount(5);
    await expect(kindOf(page, /^Total/)).toBeChecked();

    await kindOf(page, /^Amount/).click();
    await page.locator('#ge-unit').fill('pages');
    await expect(page.getByRole('checkbox', { name: /Read/ })).toBeDisabled();
    await expect(page.getByText('Counts ticks, not pages')).toBeVisible();
    await expect(page.getByText('Counts min, not pages')).toBeVisible();
    await expect(page.getByText('No amount habit counts in pages yet.')).toBeVisible();
    await page.locator('#ge-unit').fill(' MIN ');
    await expect(page.getByRole('checkbox', { name: /Meditate/ })).toBeEnabled();

    await kindOf(page, /^Run/).click();
    await expect(page.locator('#ge-unit')).toHaveCount(0);
    await expect(page.locator('#ge-target-u')).toHaveText('days in a row');
    await expect(page.getByRole('checkbox', { name: /Meditate/ })).toBeEnabled();

    await kindOf(page, /^Mixed/).click();
    await expect(page.getByLabel('Target')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '+ Add a project' })).toBeVisible();
    await axeAtBottom(page);
  });

  test('an Amount goal needs its unit, and a Run must fit its dates @laptop', async ({ page }) => {
    await addAmountHabit(page, 'Meditate', '20', 'min');
    await newGoal(page, /^Amount/, 'Meditate lots');
    await page.getByLabel('Target').fill('100');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Give the unit, like “minutes”.')).toBeVisible();
    await expect(page.locator('#ge-unit')).toBeFocused();

    await newGoal(page, /^Run/, 'Meditate 30 days');
    await page.getByLabel('Target').fill('30');
    await page.getByLabel('Starts').fill('2026-12-01');
    await page.getByLabel('Ends').fill('2026-12-21');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(
      page.getByText('That run is longer than the goal’s dates: 30 days won’t fit in 21.'),
    ).toBeVisible();
  });

  test('a Run goal grows with the days and shows its grid @laptop', async ({ page }) => {
    await addTickHabit(page, 'Meditate');
    await newGoal(page, /^Run/, 'Meditate 30 days in a row');
    await page.getByRole('checkbox', { name: /Meditate/ }).check();
    await page.getByLabel('Target').fill('30');
    await expect(page.locator('.read-back').filter({ visible: true })).toContainText(
      'A day joins the run when Meditate is done on a day it’s due, from today, with no end date. Aim: 30 days in a row.',
    );
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.locator('.gd-big .of')).toHaveText('/ 30 days in a row');
    await expect(page.getByText('Longest', { exact: true })).toBeVisible();
    await expect(page.getByText('Going now')).toBeVisible();
    await expect(
      page.getByText(
        'Each day shows here once it’s over. A day counts when every linked habit due that day is done.',
      ),
    ).toBeVisible();
    await expect(page.locator('.run-grid')).toHaveCount(0);

    await page.goto('/');
    await page.getByRole('button', { name: /^Meditate,/ }).click();
    await expect(toast(page)).toContainText('Day 1 in a row → Meditate 30 days in a row · 1/30');
    await page.goto('/goals');
    await page
      .getByRole('link', { name: /Meditate 30 days/ })
      .first()
      .click();
    await expect(page.locator('.gd-big .big')).toHaveText('1');
    await expect(page.getByText('→ 1 day')).toBeVisible();
    await axeAtBottom(page);
  });

  test('a Mixed goal weighs a habit against a project and rescales @laptop', async ({ page }) => {
    await addTickHabit(page, 'Code');
    await page.goto('/projects/new');
    await page.getByLabel('Name').fill('Sync engine');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);

    await newGoal(page, /^Mixed/, 'Launch the MVP');
    await page.getByRole('checkbox', { name: /Code/ }).check();
    await page.getByRole('button', { name: '+ Add a project' }).click();
    const sheet = page.getByRole('dialog', { name: 'Add projects' });
    await expect(sheet.getByText('0 tasks · 0 done')).toBeVisible();
    await sheet.getByRole('checkbox', { name: /Sync engine/ }).check();
    await sheet.getByRole('button', { name: 'Add 1 project' }).click();
    await expect(page.getByLabel('Weight for Sync engine')).toHaveValue('50');
    await expect(page.getByLabel('Weight for Code')).toHaveValue('50');
    await expect(page.getByText('Weights are equal again.')).toBeVisible();

    await page.getByLabel('Weight for Sync engine').fill('60');
    await page.getByLabel('Weight for Code').fill('20');
    await expect(
      page.getByText('Weights add up to 80. Each counts as its share of 80.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Make equal' }).click();
    await expect(page.getByLabel('Weight for Code')).toHaveValue('50');

    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(
      page.getByText('Give an end date: habits count against their due days up to it.'),
    ).toBeVisible();
    await page.getByLabel('Ends').fill('2027-03-31');
    await page.getByLabel('Weight for Code').fill('101');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Use a whole number from 0 to 100.')).toBeVisible();
    await page.getByLabel('Weight for Code').fill('50');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.getByText('of the way')).toBeVisible();
    await expect(page.getByText('Project · no tasks yet · weight 50')).toBeVisible();
    await expect(
      page.getByText(/Habit · (0 of \d+ due days|no due day yet) · weight 50/),
    ).toBeVisible();
    await axeAtBottom(page);

    // The project's own Goal is set on Save.
    const goalId = page.url().split('/').pop();
    const projects = await readTable<{ name: string; goal_id: string | null }>(page, 'project');
    expect(projects.find((p) => p.name === 'Sync engine')?.goal_id).toBe(goalId);
  });

  test('a Mixed goal with nothing picked says so, and a removed project takes its row away @laptop', async ({
    page,
  }) => {
    await page.goto('/projects/new');
    await page.getByLabel('Name').fill('Website');
    await page.getByRole('button', { name: 'Create project' }).click();
    await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/);
    await newGoal(page, /^Mixed/, 'Ship it');
    await page.getByLabel('Ends').fill('2027-03-31');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Pick a habit or a project for it to count.')).toBeVisible();
    await page.getByRole('button', { name: '+ Add a project' }).click();
    await page.getByRole('checkbox', { name: /Website/ }).check();
    await page.getByRole('button', { name: 'Add 1 project' }).click();
    await page.getByRole('button', { name: 'Remove Website' }).click();
    await expect(page.getByLabel('Weight for Website')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '+ Add a project' })).toBeFocused();
  });

  test('the open Mixed cases read as designed, and equal weights always add up to 100 (#172)', async ({
    page,
  }) => {
    await addTickHabit(page, 'Code');
    await addTickHabit(page, 'Read');
    await addTickHabit(page, 'Walk');
    await newGoal(page, /^Mixed/, 'Launch the MVP');
    await expect(page.getByText('Needed: habits count their due days up to it.')).toBeVisible();
    await expect(
      page
        .getByText('Nothing counts towards this goal yet. Tick a habit or add a project.')
        .first(),
    ).toBeVisible();
    for (const name of ['Code', 'Read', 'Walk'])
      await page.getByRole('checkbox', { name: new RegExp(name) }).check();
    await expect(
      page.getByText('Give an end date to see how its habits count.').first(),
    ).toBeVisible();
    await expect(page.getByLabel('Weight for Code')).toHaveValue('34');
    await expect(page.getByLabel('Weight for Read')).toHaveValue('33');
    await expect(page.getByLabel('Weight for Walk')).toHaveValue('33');
    await expect(page.getByText(/Weights add up to/)).toHaveCount(0);
  });

  test('New habit from an Amount goal opens An amount with the unit, and Back and Save return with everything kept (#172)', async ({
    page,
  }) => {
    await addTickHabit(page, 'Read');
    await newGoal(page, /^Amount/, 'Meditate lots');
    await page.locator('#ge-unit').fill('min');
    await page.getByLabel('Target').fill('500');
    await page.getByRole('button', { name: '+ New habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New habit' })).toBeVisible();
    await expect(page.getByLabel('Target per day')).toBeVisible();
    await expect(page.getByLabel('Unit')).toHaveValue('min');
    await page.getByRole('link', { name: /Back/ }).click();
    await expect(page.locator('#ge-unit')).toHaveValue('min');
    await expect(page.getByLabel('Target')).toHaveValue('500');
    await expect(page.getByLabel('Goal', { exact: true })).toHaveValue('Meditate lots');

    await page.getByRole('button', { name: '+ New habit' }).click();
    await page.getByLabel('Name').fill('Meditate');
    await page.getByLabel('Target per day').fill('20');
    await page.getByRole('button', { name: 'Daily', exact: true }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.locator('#ge-unit')).toHaveValue('min');
    await expect(page.getByRole('checkbox', { name: /Meditate/ })).toBeChecked();
    await expect(page.getByLabel('Goal', { exact: true })).toHaveValue('Meditate lots');
  });
});

test.describe('Reflow at 320px and 200% text', () => {
  test('the editor, the habit editor and the goal pages never overflow or split a word', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await addAmountHabit(page, 'Meditate every single morning before work', '20', 'minutes');
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'An amount' }).click();
    await largeText(page);
    await settle(page);
    await expectNoHorizontalOverflow(page, 'habit editor, amount');
    expect(await splitWords(page)).toEqual([]);

    await page.goto('/');
    await largeText(page);
    await settle(page);
    await expectNoHorizontalOverflow(page, 'Today with a stepper');
    expect(await splitWords(page)).toEqual([]);

    for (const type of [/^Amount/, /^Run/, /^Mixed/]) {
      await page.goto('/goals/new');
      await largeText(page);
      await kindOf(page, type).click();
      await settle(page);
      await expectNoHorizontalOverflow(page, `goal editor ${type}`);
      expect(await splitWords(page)).toEqual([]);
    }

    await newGoal(page, /^Amount/, 'Meditate a very large number of minutes this year');
    await page.locator('#ge-unit').fill('minutes');
    await page.getByRole('checkbox', { name: /Meditate/ }).check();
    await page.getByLabel('Target').fill('1000000');
    await page.getByLabel('Ends').fill('2027-12-31');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await largeText(page);
    await settle(page);
    await expectNoHorizontalOverflow(page, 'Amount goal page');
    expect(await splitWords(page)).toEqual([]);
  });
});
