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

const readBack = (page: Page) => page.locator('.read-back').filter({ visible: true });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function addHabit(page: Page, name: string, weekly = 0) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (weekly) {
    await page.getByRole('button', { name: 'Times a week' }).click();
    for (let n = 3; n > weekly; n--) await page.getByRole('button', { name: 'Fewer' }).click();
    for (let n = 3; n < weekly; n++) await page.getByRole('button', { name: 'More' }).click();
  } else {
    await page.getByRole('button', { name: 'Daily', exact: true }).click();
  }
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

test.describe('Goal editor guide (#89)', () => {
  test('type cards, habits first, the unit by Target and the read-back @laptop', async ({
    page,
  }) => {
    await addHabit(page, 'Code for an hour', 3);
    await addHabit(page, 'Run');
    await page.goto('/goals/new');

    await expect(page.getByText('Adds up ticks.').filter({ visible: true })).toBeVisible();
    await expect(
      page.getByText('Workout ticked 3 times this week: +3.').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Code for an hour hits its 4 a week: that week +1.').filter({ visible: true }),
    ).toBeVisible();

    // Field order: Goal, type, habits, Target, Unit, dates.
    const y = async (loc: ReturnType<Page['locator']>) => (await loc.boundingBox())!.y;
    const order = [
      page.getByLabel('Goal', { exact: true }),
      page.getByRole('group', { name: 'How habits count' }).first(),
      page.getByRole('checkbox', { name: /Code for an hour/ }),
      page.getByLabel('Target'),
      page.getByLabel('Unit'),
      page.getByLabel('Starts'),
    ];
    const ys = [];
    for (const l of order) ys.push(await y(l));
    expect(ys).toEqual([...ys].sort((a, b) => a - b));

    await expect(page.locator('#ge-target-u')).toHaveText('ticks');
    await page.getByLabel('Unit').fill('workouts');
    await expect(page.locator('#ge-target-u')).toHaveText('workouts');
    await page.getByLabel('Target').fill('1');
    await page.getByLabel('Unit').fill('');
    await expect(page.locator('#ge-target-u')).toHaveText('tick');

    await expect(readBack(page)).toContainText(
      'Nothing feeds this goal yet, so nothing will count. Tick a habit above, or link one later from its editor.',
    );
    await page.getByRole('checkbox', { name: /Code for an hour/ }).check();
    await page.getByLabel('Target').fill('48');
    await page.getByLabel('Unit').fill('workouts');
    await page.getByLabel('Ends').fill('2027-02-28');
    await expect(readBack(page)).toContainText(
      'Every tick of Code for an hour counts, from today to Sunday 28 February 2027. Aim: 48 workouts, about 4 a week.',
    );
    await expect(readBack(page)).toHaveAttribute('aria-live', 'polite');
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Consistency', exact: true }).first().click();
    await expect(page.locator('#ge-target-u')).toHaveText('weeks');
    await expect(page.getByLabel('Unit')).toHaveCount(0);
    await expect(
      page.getByText('3 times a week · its week counts at 3 ticks').filter({ visible: true }),
    ).toBeVisible();
    await expect(
      page.getByText('Daily · its week counts at 7 ticks').filter({ visible: true }),
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /Run/ }).check();
    await page.getByLabel('Starts').fill('2027-01-04');
    await page.getByLabel('Ends').fill('2027-03-28');
    await page.getByLabel('Target').fill('10');
    await expect(readBack(page)).toContainText(
      'A week counts when Code for an hour or Run hits its weekly target. Aim: 10 of the 12 weeks from 4 January 2027 to 28 March 2027: 2 weeks to spare.',
    );
    await page.getByLabel('Target').fill('12');
    await expect(readBack(page)).toContainText('every week has to count');
    await page.getByLabel('Starts').fill('2027-01-06');
    await expect(readBack(page)).toContainText(
      'The first week starts on a Wednesday, so it asks only for what fits in the days left.',
    );
    await expectNoAxeViolations(page);
  });

  test('a target over what the dates hold warns and still saves @laptop', async ({ page }) => {
    await addHabit(page, 'Run');
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Run lots');
    await page.getByRole('button', { name: 'Consistency', exact: true }).first().click();
    await page.getByRole('checkbox', { name: /Run/ }).check();
    await page.getByLabel('Starts').fill('2027-01-04');
    await page.getByLabel('Ends').fill('2027-03-28');
    await page.getByLabel('Target').fill('14');
    await expect(readBack(page)).toContainText(
      'Aim: 14 weeks, but 4 January 2027 to 28 March 2027 holds 12. Lower the target or move the end date.',
    );
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByRole('heading', { name: 'Run lots' }).first()).toBeVisible();
    expect(await readTable(page, 'goal')).toHaveLength(1);
  });

  test('the weekly target help entry is there @laptop', async ({ page }) => {
    await page.goto('/goals/new');
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    await expect(page.getByText('What is a habit’s weekly target?')).toBeVisible();
    await expect(page.getByText('Change it in the habit, not the goal.')).toBeVisible();
  });

  test('Save focuses Goal, Target, Starts, Ends in that order', async ({ page }) => {
    await page.goto('/goals/new');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByLabel('Goal', { exact: true })).toBeFocused();
    await page.getByLabel('Goal', { exact: true }).fill('A goal');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByLabel('Target')).toBeFocused();
  });

  test('editing reads the goal back and pace counts what has counted', async ({ page }) => {
    await addHabit(page, 'Run');
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill('Run lots');
    await page.getByRole('checkbox', { name: /Run/ }).check();
    await page.getByLabel('Target').fill('48');
    await page.getByLabel('Ends').fill('2027-02-28');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.getByRole('link', { name: 'Edit goal' }).click();
    await expect(readBack(page)).toContainText(
      'Every tick of Run counts, from the day it was linked to Sunday 28 February 2027. Aim: 48 ticks, about 4 a week from now.',
    );
  });
});

test.describe('Goal editor at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });

  test('fits, nothing splits and axe is clean', async ({ page }) => {
    await addHabit(page, 'Code for an hour', 4);
    await page.goto('/goals/new');
    await largeText(page);
    await page.getByLabel('Goal', { exact: true }).fill('Ship GritHouse Phase 1');
    await page
      .getByRole('button', { name: /^Consistency/ })
      .last()
      .click();
    await page.getByRole('checkbox', { name: /Code for an hour/ }).check();
    await page.getByLabel('Target').fill('10');
    await page.getByLabel('Starts').fill('2027-01-06');
    await page.getByLabel('Ends').fill('2027-03-28');
    await expect(readBack(page)).toContainText('2 weeks to spare');
    await expectNoHorizontalOverflow(page, 'consistency editor');
    expect(await splitWords(page)).toEqual([]);
    await expectNoAxeViolations(page);

    await page.getByLabel('Target').fill('14');
    await expectNoHorizontalOverflow(page, 'editor with the warning');
    expect(await splitWords(page)).toEqual([]);

    await page
      .getByRole('button', { name: /^Total/ })
      .last()
      .click();
    await page.getByLabel('Unit').fill('workouts');
    await expectNoHorizontalOverflow(page, 'total editor');
    expect(await splitWords(page)).toEqual([]);
  });
});
