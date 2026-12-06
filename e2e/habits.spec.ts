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

async function addHabit(
  page: Page,
  { name, often = 'Daily', cue = '' }: { name: string; often?: string; cue?: string },
) {
  await page.getByRole('link', { name: 'Add a habit' }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: often, exact: true }).click();
  if (cue) await page.getByLabel('When will you do it?').fill(cue);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

const row = (page: Page, name: string): Locator =>
  page.getByRole('button', { name: new RegExp(`^${name},`) });

test.describe('Today with no habits', () => {
  test('offers Add a habit in place of the pending note @laptop', async ({ page }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add a habit' })).toBeVisible();
    await expect(page.getByText('arrives in a later update')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Set a goal first' })).toHaveCount(0);
    await expect(page).toHaveTitle('Today · GritHouse');
    await expectNoAxeViolations(page);
  });
});

test.describe('Habit editor', () => {
  test('creates a habit and lists it on Today @laptop', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Add a habit' }).click();
    await expect(page).toHaveTitle('New habit · GritHouse');
    await expect(page.getByRole('heading', { level: 1, name: 'New habit' })).toBeVisible();
    await expect(page.getByText('Counts towards')).toHaveCount(0);
    await page.getByLabel('Name').fill('Code for an hour');
    await page.getByRole('button', { name: 'indigo' }).click();
    await page.getByRole('button', { name: 'pen' }).click();
    await page.getByRole('button', { name: 'Times a week' }).click();
    await page.getByRole('button', { name: 'More' }).click();
    await expect(page.getByText('4 times a week')).toBeVisible();
    await expect(page.getByText('Any 4 days count.')).toBeVisible();
    await page.getByLabel('When will you do it?').fill('After dinner, at the desk');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Save habit' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('After dinner, at the desk')).toBeVisible();
    await expect(page.getByText('0 of 4 this week')).toBeVisible();
    await expect(page.getByText('Habits', { exact: true })).toBeVisible();
    await expect(page.getByText('1 today')).toBeVisible();

    const [habit] = await readTable<Record<string, unknown>>(page, 'habit');
    expect(habit).toMatchObject({
      name: 'Code for an hour',
      icon: 'pen',
      color: 'indigo',
      kind: 'yes_no',
      when_cue: 'After dinner, at the desk',
      archived: false,
      deleted_at: null,
    });
    const [schedule] = await readTable<Record<string, unknown>>(page, 'habit_schedule');
    expect(schedule).toMatchObject({
      habit_id: habit!.id,
      effective_from: '2026-12-06',
      rule: 'times_per_week',
      times_per_week: 4,
    });
    await expectNoAxeViolations(page);
  });

  test('set days shows seven day toggles and stores the chosen days', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Add a habit' }).click();
    await page.getByLabel('Name').fill('Lift');
    await page.getByRole('button', { name: 'Set days' }).click();
    const days = page.getByRole('group', { name: 'Days' });
    await expect(days.getByRole('button')).toHaveCount(7);
    for (const d of ['Tue', 'Thu', 'Fri']) await days.getByRole('button', { name: d }).click();
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Save habit' }).click();
    const [schedule] = await readTable<Record<string, unknown>>(page, 'habit_schedule');
    expect(schedule).toMatchObject({ rule: 'set_days', days: [1, 3] });
  });

  test('an empty name is refused and focused', async ({ page }) => {
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Name')).toBeFocused();
    expect(await readTable(page, 'habit')).toHaveLength(0);
    await page.getByLabel('Name').fill('Read');
    await expect(page.getByLabel('Name')).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('editing the schedule appends a version effective today and keeps the old one', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Walk', often: 'Daily' });
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    await page.goto(`/habits/${habit!.id}`);
    await expect(page).toHaveTitle('Edit habit · GritHouse');
    await expect(page.getByLabel('Name')).toHaveValue('Walk');
    await expect(page.getByRole('button', { name: 'Daily' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByLabel('Name').fill('Evening walk');
    await page.getByRole('button', { name: 'Times a week' }).click();
    await page.getByRole('button', { name: 'Fewer' }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('Evening walk')).toBeVisible();
    await expect(page.getByText('0 of 2 this week')).toBeVisible();
    const versions = await readTable<{ rule: string; effective_from: string }>(
      page,
      'habit_schedule',
    );
    expect(versions.map((v) => v.rule).sort()).toEqual(['daily', 'times_per_week']);
    expect(versions.every((v) => v.effective_from === '2026-12-06')).toBe(true);
  });

  test('archive hides the habit from Today and keeps its record', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Stretch' });
    await row(page, 'Stretch').click();
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    await page.goto(`/habits/${habit!.id}`);
    await page.getByRole('button', { name: 'Archive habit' }).click();
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
    const [saved] = await readTable<{ archived: boolean; deleted_at: string | null }>(
      page,
      'habit',
    );
    expect(saved).toMatchObject({ archived: true, deleted_at: null });
    expect(await readTable(page, 'checkin')).toHaveLength(1);
  });

  test('an unknown habit goes back to Today', async ({ page }) => {
    await page.goto('/habits/does-not-exist');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  });
});

test.describe('Today with habits', () => {
  test('a tap checks in at once, names the state for screen readers and survives a reload @laptop', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Exercise', often: 'Times a week', cue: 'After work' });
    const box = page.getByRole('button', { name: 'Exercise, not done today, 0 of 3 this week' });
    await expect(box).toHaveAttribute('aria-pressed', 'false');
    const size = (await box.boundingBox())!;
    expect(size.width).toBeGreaterThanOrEqual(44);
    expect(size.height).toBeGreaterThanOrEqual(44);

    await box.click();
    const done = page.getByRole('button', { name: 'Exercise, done today, 1 of 3 this week' });
    await expect(done).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Done', { exact: true })).toBeVisible();
    await expect(page.getByText('1 of 1 done').filter({ visible: true })).toBeVisible();
    await expectNoAxeViolations(page);

    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    const [c] = await readTable<Record<string, unknown>>(page, 'checkin');
    expect(c).toMatchObject({ local_date: '2026-12-06', action: 'add', value: 1 });
    const outbox = await readTable<{ table: string }>(page, 'outbox');
    expect(outbox.map((o) => o.table)).toEqual(['habit', 'habit_schedule', 'checkin']);

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Exercise, done today, 1 of 3 this week' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await done.click();
    await expect(
      page.getByRole('button', { name: 'Exercise, not done today, 0 of 3 this week' }),
    ).toBeVisible();
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(2);
    const events = await readTable<{ action: string }>(page, 'checkin');
    expect(events.map((e) => e.action).sort()).toEqual(['add', 'remove']);
  });

  test('the box changes within 100 ms of the tap', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Read' });
    const ms = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const box = document.querySelector<HTMLElement>('.check')!;
          let t0 = 0;
          new MutationObserver(() => resolve(performance.now() - t0)).observe(box, {
            attributes: true,
            attributeFilter: ['aria-pressed'],
          });
          t0 = performance.now();
          box.click();
        }),
    );
    expect(ms).toBeLessThan(100);
  });

  test('rapid taps settle on the last one', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Read' });
    const box = page.locator('.check');
    await box.click();
    await box.click();
    await box.click();
    await expect(box).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(3);
    await page.reload();
    await expect(page.locator('.check')).toHaveAttribute('aria-pressed', 'true');
  });

  test('works offline', async ({ page, context }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Read' });
    await context.setOffline(true);
    await page.locator('.check').click();
    await expect(page.locator('.check')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    await context.setOffline(false);
  });

  test('the strip logs a past day, up to 7 days back, in past-day mode @laptop', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily', cue: 'At the desk' });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.reload();
    const strip = page.getByRole('group', { name: 'This week' });
    await expect(strip.getByRole('button')).toHaveCount(7);
    await expect(strip.getByRole('button').first()).toHaveAccessibleName(
      'Mon 30 November, 0 of 0 done',
    );
    await expect(strip.getByRole('button').last()).toHaveAccessibleName(
      'Sun 6 December, 0 of 1 done, selected',
    );

    await strip.getByRole('button', { name: /^Fri 4 December/ }).click();
    await expect(page).toHaveTitle('Fri 4 Dec · GritHouse');
    await expect(page.getByRole('heading', { level: 1, name: 'Friday' })).toBeVisible();
    await expect(page.getByText('2 days ago')).toBeVisible();
    await expect(page.getByText('Logging for Friday 4 Dec')).toBeVisible();
    await expect(page.getByText('Scheduled that day')).toBeVisible();
    await expect(page.getByText('counted in this week')).toBeVisible();
    await expect(
      page.getByText(
        'Friday is judged by the schedule you had on Friday. You can log it until Friday 11 Dec.',
      ),
    ).toBeVisible();
    await expect(page.getByLabel('How’s today?')).toHaveCount(0);
    await expectNoAxeViolations(page);

    await page.getByRole('button', { name: 'Code, not done on Friday, 0 of 6 this week' }).click();
    await expect(page.getByRole('button', { name: /^Code, done on Friday/ })).toBeVisible();
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    const [c] = await readTable<{ local_date: string }>(page, 'checkin');
    expect(c!.local_date).toBe('2026-12-04');
    await expect(strip.getByRole('button', { name: /^Fri 4 December, 1 of 1 done/ })).toBeVisible();

    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(page).toHaveTitle('Today · GritHouse');
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(page.getByText('1 of 6 this week')).toBeVisible();
  });

  test('a habit made today is not listed on days before it existed', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Code' });
    await page.getByRole('button', { name: /^Thu 3 December/ }).click();
    await expect(page.getByText('Scheduled that day')).toBeVisible();
    await expect(page.locator('.check')).toHaveCount(0);
  });

  test('help describes what is built', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Code' });
    await page.getByRole('button', { name: 'Help' }).first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Help · Today')).toBeVisible();
    await expect(dialog.getByText('How do I mark a habit done?')).toBeVisible();
    await expect(dialog.getByText('I missed a day.')).toBeVisible();
    await expect(dialog.getByText('What’s the line under a habit?')).toHaveCount(0);
  });

  test('Today and the editor fit at 320 px and at 200% text', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await addHabit(page, {
      name: 'A habit with a rather long name that has to wrap',
      often: 'Times a week',
      cue: 'After I have finished the washing up and put everything away',
    });
    for (const scale of ['100%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expectNoHorizontalOverflow(page, `Today at ${scale}`);
      await page.getByRole('button', { name: /^Thu 3 December/ }).click();
      await expectNoHorizontalOverflow(page, `past day at ${scale}`);
      await page.getByRole('button', { name: 'Back to today' }).click();
    }
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    for (const scale of ['100%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      await expectNoHorizontalOverflow(page, `editor at ${scale}`);
    }
  });
});

test.describe('laptop layout @laptop', () => {
  test('Today keeps the sidebar, the strip at 520 px and Help beside the count', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await addHabit(page, { name: 'Exercise' });
    const strip = (await page.getByRole('group', { name: 'This week' }).boundingBox())!;
    expect(strip.width).toBeLessThanOrEqual(521);
    await expect(page.getByRole('navigation', { name: 'Main' }).first()).toBeVisible();
    await expect(page.getByText('0 of 1 done').filter({ visible: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Help' }).filter({ visible: true })).toHaveCount(
      1,
    );
    const h1 = (await page.getByRole('heading', { level: 1 }).boundingBox())!;
    expect(strip.y).toBeGreaterThan(h1.y + h1.height - 1);
    await page.getByRole('button', { name: /^Fri 4 December/ }).click();
    await expect(page.getByText('Logging for Friday 4 Dec')).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('the habit editor opens without the sidebar and passes axe', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/habits/new');
    await expect(page.getByRole('heading', { level: 1, name: 'New habit' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});
