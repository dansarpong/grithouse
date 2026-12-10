import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  readTable,
  seedSession,
  SUPABASE_URL,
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
    await expect(page.getByRole('link', { name: 'Set a goal first' })).toBeVisible();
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
    await expect(page.getByText('Counts towards').filter({ visible: true })).toHaveCount(1);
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
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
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
    await page.getByRole('button', { name: 'Save changes' }).click();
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

  test('an unknown habit says so and offers Today', async ({ page }) => {
    await page.goto('/habits/does-not-exist');
    await expect(page.getByRole('heading', { name: 'This habit isn’t here.' })).toBeVisible();
    await expect(page).toHaveTitle('Not found · GritHouse');
  });
});

test.describe('Today with habits', () => {
  test('a tap checks in at once, names the state for screen readers and survives a reload @laptop', async ({
    page,
  }) => {
    // The server isn't answering, so the writes stay in the outbox where this test reads them.
    await page.route(`${SUPABASE_URL}/rest/v1/**`, (route) =>
      route.fulfill({ status: 503, body: '' }),
    );
    await page.route(`${SUPABASE_URL}/rest/v1/rpc/pull_changes`, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"now":"2026-12-06T10:00:00.000000Z","rows":[]}',
      }),
    );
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
    expect(outbox.map((o) => o.table)).toEqual([
      'habit',
      'habit_schedule',
      'checkin',
      'activity_event',
    ]);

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

  test('the strip logs a past day in past-day mode @laptop', async ({ page }) => {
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
        'Friday is judged by the schedule you had on Friday. You can log it until Thursday 10 Dec.',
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
    await expect(page.locator('.habit-meta .num')).toHaveText('1 of 6 this week');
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
    await expect(dialog.getByText('What’s the line under a habit?')).toBeVisible();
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

  test('the habit editor follows L1-HabitEditor', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/habits/new');
    const side = page.getByRole('navigation', { name: 'Main' });
    await expect(side).toBeVisible();
    await expect(side.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    const h1 = page.getByRole('heading', { level: 1, name: 'New habit' });
    await expect(h1).toBeVisible();
    expect(await h1.evaluate((el) => getComputedStyle(el).fontSize)).toBe('56px');
    const links = page.locator('.back-link');
    await expect(links).toHaveText('Today');
    const [bl, hb, help, form] = await Promise.all([
      links.boundingBox(),
      h1.boundingBox(),
      page.getByRole('button', { name: 'Help' }).filter({ visible: true }).boundingBox(),
      page.locator('.editor-form').boundingBox(),
    ]);
    expect(bl!.y + bl!.height).toBeLessThanOrEqual(hb!.y + 1);
    expect(help!.x).toBeGreaterThan(hb!.x + hb!.width);
    expect(help!.y).toBeGreaterThanOrEqual(bl!.y);
    expect(form!.width).toBeLessThanOrEqual(560);
    const rule = await page
      .locator('.title-row')
      .evaluate((el) => getComputedStyle(el).borderBottomWidth);
    expect(rule).toBe('2px');
    await expect(page.getByText('Counts towards').filter({ visible: true })).toHaveCount(1);

    // The Primary follows the When field and the reminder switch under it (#141), and isn't pinned to the bottom of the screen.
    const when = (await page.locator('#he-remind').boundingBox())!;
    const save = (await page.getByRole('button', { name: 'Save habit' }).boundingBox())!;
    expect(save.y).toBeGreaterThan(when.y);
    expect(save.y - (when.y + when.height)).toBeLessThan(40);
    expect(save.width).toBeGreaterThan(300);
    await expectNoAxeViolations(page);

    await page.getByLabel('Name').fill('Walk');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    await page.goto(`/habits/${habit!.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Edit habit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Archive habit' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const idOf = async (page: Page, name: string) => {
  let id = '';
  await expect
    .poll(async () => {
      const rows = await readTable<{ id: string; name: string }>(page, 'habit');
      id = rows.find((h) => h.name === name)?.id ?? '';
      return id;
    })
    .not.toBe('');
  return id;
};

test.describe('Today actions and All habits', () => {
  test('Today ends its list with Add a habit and All habits, and All habits lists them @laptop', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Stretch', often: 'Daily', cue: 'After coffee' });
    await addHabit(page, { name: 'Run', often: 'Times a week' });
    const actions = page.locator('.habit-actions');
    await expect(actions.getByRole('link')).toHaveText(['+ Add a habit', 'All habits']);
    const lastRow = (await page.locator('.habit-row').last().boundingBox())!;
    const first = (await actions.getByRole('link').first().boundingBox())!;
    expect(first.y).toBeGreaterThan(lastRow.y + lastRow.height - 1);
    expect(first.height).toBeGreaterThanOrEqual(44);

    await actions.getByRole('link', { name: 'All habits' }).click();
    await expect(page).toHaveTitle('Habits · GritHouse');
    await expect(page.getByRole('heading', { level: 1, name: 'Habits' })).toBeFocused();
    await expect(page.getByText('Active', { exact: true })).toBeVisible();
    await expect(page.locator('.habit-link')).toHaveCount(2);
    await expect(page.locator('.habit-link').first()).toContainText('Daily · After coffee');
    await expect(page.locator('.habit-link').last()).toContainText('3 times a week');
    await expect(page.getByText('Archived', { exact: true })).toHaveCount(0);
    await expect(
      page.getByText(
        'Archived habits are off Today and the week strip. Their check-ins are kept. Open one to bring it back.',
      ),
    ).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).getByRole('link', {
        name: 'Today',
      }),
    ).toHaveAttribute('aria-current', 'page');
    await expectNoAxeViolations(page);

    await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'New habit' })).toBeVisible();
    await page.getByRole('link', { name: 'Back' }).or(page.locator('.back-link')).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  });

  test('archiving shows a toast with Undo; the habit is listed as archived and can be unarchived', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Meditate', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
    await page.getByRole('button', { name: 'Archive habit' }).click();
    const t = toast(page);
    await expect(t).toContainText('Meditate archived');
    await expect(t).toContainText('Find it in All habits');
    await expect(t.getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(t).toBeHidden({ timeout: 7000 });

    await page.goto('/habits');
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    const archived = page.locator('.habit-link').filter({ hasText: 'Archived' });
    await expect(archived).toContainText('Archived Sun 6 Dec · check-ins kept');
    await archived.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit habit' })).toBeVisible();
    await expect(
      page.getByText('Archived on Sun 6 Dec. It’s off Today; its check-ins are kept.'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Delete habit' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Archive habit', exact: true })).toHaveCount(0);
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Unarchive habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(toast(page)).toContainText('Meditate is back on Today');
    await expect(toast(page)).toContainText('Counts from today');
    await expect(toast(page).getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await expect(row(page, 'Meditate')).toBeVisible();
    const [saved] = await readTable<{ archived: boolean }>(page, 'habit');
    expect(saved!.archived).toBe(false);
  });

  test('an Undo that cannot be saved says the habit is still archived and links to All habits', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const w = window as unknown as { failPut?: string };
        if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
        return put.apply(this, args);
      };
    });
    await page.goto('/');
    await addHabit(page, { name: 'Meditate, 5 min', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Meditate, 5 min')}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(toast(page)).toContainText('Meditate, 5 min archived');
    await page.evaluate(() => {
      (window as unknown as { failPut?: string }).failPut = 'QuotaExceededError';
    });
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Meditate, 5 min is still archived');
    await expect(alert).toContainText(
      'This device is out of storage. Free up some space, then unarchive it.',
    );
    const link = alert.getByRole('link', { name: 'All habits' });
    // A 44px target can measure 43.9999 once a fractional layout rounds.
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(43.9);
    await page.waitForTimeout(4600);
    await expect(alert).toBeVisible();
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Habits' })).toBeVisible();
    await expect(alert).toHaveCount(0);
    const [saved] = await readTable<{ archived: boolean }>(page, 'habit');
    expect(saved!.archived).toBe(true);
  });

  test('Undo on the archive toast brings the habit back', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Meditate', often: 'Daily' });
    await addHabit(page, { name: 'Walk', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
    await page.getByRole('button', { name: 'Archive habit' }).click();
    await expect(row(page, 'Meditate')).toHaveCount(0);
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(row(page, 'Meditate')).toBeVisible();
    await expect(toast(page)).toBeHidden();
  });

  test('a day with nothing due says so and still offers the actions', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Lift', often: 'Set days' });
    // Today is Sunday; Mon to Fri are on by default, so nothing is due.
    await expect(page.getByText('Nothing due today.')).toBeVisible();
    await expect(page.getByText('Your habits are set for other days.')).toBeVisible();
    await expect(page.getByText('0 today')).toBeVisible();
    await expect(page.locator('.habit-actions').getByRole('link')).toHaveText([
      '+ Add a habit',
      'All habits',
    ]);
    await expect(page.locator('.dashed, .example-row')).toHaveCount(0);
    await page.getByRole('button', { name: /^Thu 3 December/ }).click();
    await expect(page.getByText('Nothing was scheduled on Thursday.')).toBeVisible();
    await expect(
      page.getByText('Habits count only on their set days, and only from the day they were added.'),
    ).toBeVisible();
    await expect(page.getByText('Scheduled that day')).toBeVisible();
    await expect(page.locator('.habit-actions')).toHaveCount(0);
    await expectNoAxeViolations(page);
  });

  test('the empty state button ends in a plus and is as wide as its content on a laptop @laptop', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    const btn = page.getByRole('link', { name: 'Add a habit' });
    await expect(btn.locator('svg path')).toHaveAttribute('d', 'M12 5v14M5 12h14');
    const box = (await btn.boundingBox())!;
    const text = (await page.getByRole('heading', { level: 2 }).boundingBox())!;
    if (isMobile) expect(box.width).toBeGreaterThan(300);
    else {
      expect(box.width).toBeLessThan(260);
      expect(Math.abs(box.x - text.x)).toBeLessThan(2);
    }
  });
});

test.describe('All habits, archived and laptop', () => {
  test('when every habit is archived, Today keeps its first-run content and links to All habits', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /All habits/ })).toHaveCount(0);
    await addHabit(page, { name: 'Meditate', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(
      page.getByRole('heading', { name: 'Start with one habit you already half-do.' }),
    ).toBeVisible();
    const link = page.getByRole('link', { name: 'All habits · 1 archived' });
    await expect(link).toBeVisible();
    const [l, add] = await Promise.all([
      link.boundingBox(),
      page.getByRole('link', { name: 'Add a habit' }).boundingBox(),
    ]);
    expect(l!.y).toBeGreaterThan(add!.y + add!.height - 1);
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Habits' })).toBeVisible();
    await expect(page.locator('.habit-link')).toHaveCount(1);
    await expect(page.locator('.habit-link')).toContainText('Archived');
  });

  test('on a laptop the archived link sits in the buttons row, left-aligned after Add @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await addHabit(page, { name: 'Meditate', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Meditate')}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    const link = page.getByRole('link', { name: 'All habits · 1 archived' });
    await expect(link).toBeVisible();
    const [l, add] = await Promise.all([
      link.boundingBox(),
      page.getByRole('link', { name: 'Set a goal first' }).filter({ visible: true }).boundingBox(),
    ]);
    expect(l!.x).toBeGreaterThanOrEqual(add!.x + add!.width);
    expect(l!.x - (add!.x + add!.width)).toBeLessThan(40);
    expect(Math.abs(l!.y + l!.height / 2 - (add!.y + add!.height / 2))).toBeLessThan(8);
  });

  test('Unarchive with an invalid field shows the error and leaves the habit archived', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Meditate', often: 'Daily' });
    const id = await idOf(page, 'Meditate');
    await page.goto(`/habits/${id}`);
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Start with one habit' })).toBeVisible();
    await page.goto(`/habits/${id}`);
    await expect(page.getByRole('button', { name: 'Unarchive habit' })).toBeVisible();
    await page.getByLabel('Name').fill('');
    await page.getByRole('button', { name: 'Unarchive habit' }).click();
    await expect(page.getByLabel('Name')).toBeFocused();
    await expect(page.getByRole('heading', { level: 1, name: 'Edit habit' })).toBeVisible();
    const [saved] = await readTable<{ archived: boolean }>(page, 'habit');
    expect(saved!.archived).toBe(true);
    await expect(toast(page)).toHaveCount(0);
  });

  test('laptop toasts are fixed to the viewport, 16 px from the bottom, on the list column @laptop', async ({
    page,
    isMobile,
  }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.setViewportSize({ width: 1280, height: 500 });
    await page.goto('/');
    for (const name of ['One', 'Two', 'Three', 'Four', 'Five', 'Six'])
      await addHabit(page, { name, often: 'Daily' });
    await row(page, 'One').click();
    await page.mouse.wheel(0, 2000);
    await page.waitForTimeout(500);
    const box = (await toast(page).locator('.toast').boundingBox())!;
    expect(500 - (box.y + box.height)).toBeCloseTo(16, 0);
    expect(box.width).toBeLessThanOrEqual(480);
    const col = (await page.locator('.col-main').boundingBox())!;
    expect(box.x).toBeCloseTo(col.x, 0);
  });

  test('laptop All habits follows L1-Habits @laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await addHabit(page, { name: 'Stretch', often: 'Daily' });
    await page.goto('/habits');
    const side = page.getByRole('navigation', { name: 'Main' });
    await expect(side.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('.back-link')).toHaveText('Today');
    const h1 = page.getByRole('heading', { level: 1, name: 'Habits' });
    expect(await h1.evaluate((el) => getComputedStyle(el).fontSize)).toBe('56px');
    const add = page.getByRole('link', { name: 'Add a habit' });
    const help = page.getByRole('button', { name: 'Help' }).filter({ visible: true });
    const [a, hb, hp, list, row] = await Promise.all([
      add.boundingBox(),
      h1.boundingBox(),
      help.boundingBox(),
      page.locator('.habits-body').boundingBox(),
      page.locator('.habit-link').boundingBox(),
    ]);
    expect(a!.x).toBeGreaterThan(hb!.x + hb!.width);
    expect(hp!.x).toBeGreaterThan(a!.x);
    expect(a!.width).toBe(44);
    expect(list!.width).toBeLessThanOrEqual(720);
    expect(row!.width).toBeLessThanOrEqual(720);
    expect(
      await page.locator('.title-row').evaluate((el) => getComputedStyle(el).borderBottomWidth),
    ).toBe('2px');
    await expect(page.locator('aside')).toHaveCount(0);
    await expectNoAxeViolations(page);
  });
});

test.describe('Tick not saved', () => {
  const failCheckins = async (page: Page) => {
    await page.addInitScript(() => {
      const w = window as unknown as { failPut?: string | null };
      for (const m of ['put', 'add'] as const) {
        const orig = IDBObjectStore.prototype[m];
        IDBObjectStore.prototype[m] = function (...args: Parameters<typeof orig>) {
          if (this.name === 'checkin' && w.failPut) throw new DOMException('no', w.failPut);
          return orig.apply(this, args);
        };
      }
    });
  };
  const fail = (page: Page, name: string | null) =>
    page.evaluate((n) => ((window as unknown as { failPut?: string | null }).failPut = n), name);
  const FULL = 'This device is out of storage. Free up some space, then tap the box again.';
  const OTHER = 'That change wasn’t saved on this device. Tap the box to try again.';

  test('a tick that fails shows the error toast, keeps the box empty and clears on the retry', async ({
    page,
  }) => {
    await failCheckins(page);
    await page.goto('/');
    await addHabit(page, { name: 'Workout', often: 'Times a week' });
    await fail(page, 'QuotaExceededError');
    await row(page, 'Workout').click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Workout wasn’t marked done');
    await expect(alert).toContainText(FULL);
    await expect(alert).not.toContainText('done today');
    await expect(alert.getByRole('button', { name: 'Undo' })).toHaveCount(0);
    await expect(alert.getByRole('button', { name: 'Close' })).toBeVisible();
    await alert.evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
    const close = (await alert.getByRole('button', { name: 'Close' }).boundingBox())!;
    expect(close.width).toBeGreaterThanOrEqual(44);
    expect(close.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByRole('button', { name: /^Workout, not done today/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expectNoAxeViolations(page);

    // No timeout.
    await page.waitForTimeout(4600);
    await expect(alert).toBeVisible();

    // Tapping the box again is the retry: the error goes, and the success toast takes over.
    await fail(page, null);
    await row(page, 'Workout').click();
    await expect(alert).toHaveCount(0);
    await expect(toast(page)).toContainText('Workout done');
    expect(await readTable(page, 'checkin')).toHaveLength(1);
  });

  test('an untick that fails says the habit is still marked done; Close dismisses it', async ({
    page,
  }) => {
    await failCheckins(page);
    await page.goto('/');
    await addHabit(page, { name: 'Workout', often: 'Times a week' });
    await row(page, 'Workout').click();
    await expect(toast(page)).toContainText('Workout done');
    await fail(page, 'InvalidStateError');
    await row(page, 'Workout').click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Workout is still marked done');
    await expect(alert).toContainText(OTHER);
    await expect(page.getByRole('button', { name: /^Workout, done today/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await alert.getByRole('button', { name: 'Close' }).click();
    await expect(alert).toHaveCount(0);
  });

  test('unticking another habit leaves the error toast in place', async ({ page }) => {
    await failCheckins(page);
    await page.goto('/');
    await addHabit(page, { name: 'Workout', often: 'Times a week' });
    await addHabit(page, { name: 'Read', often: 'Times a week' });
    await row(page, 'Read').click();
    await expect(toast(page)).toContainText('Read done');
    await fail(page, 'InvalidStateError');
    await row(page, 'Workout').click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('Workout wasn’t marked done');
    await fail(page, null);
    await row(page, 'Read').click();
    await expect(page.getByRole('button', { name: /^Read, not done today/ })).toBeVisible();
    await expect(alert).toContainText('Workout wasn’t marked done');
  });

  test('on a past day the title names the day', async ({ page }) => {
    await failCheckins(page);
    await page.clock.setFixedTime(new Date('2026-12-01T10:00:00Z'));
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily' });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.reload();
    await page
      .getByRole('group', { name: 'This week' })
      .getByRole('button', { name: /^Fri 4 December/ })
      .click();
    await fail(page, 'InvalidStateError');
    await row(page, 'Code').click();
    await expect(page.getByRole('alert')).toContainText('Code wasn’t marked done for Friday');
  });
});

test.describe('Tick toast', () => {
  test('says what moved, with Undo that appends a remove @laptop', async ({ page, isMobile }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Stretch', often: 'Times a week' });
    await row(page, 'Stretch').click();
    const t = toast(page);
    await expect(t).toContainText('Stretch done');
    await expect(t).toContainText('Not counting towards a goal yet');
    await expect(t.locator('.toast-xp')).toHaveText('+10 XP');
    const style = await t.locator('.toast').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, h: el.getBoundingClientRect().height };
    });
    expect(style.bg).toBe('rgb(17, 17, 17)');
    expect(style.h).toBeGreaterThanOrEqual(56);
    await page.waitForTimeout(400);
    if (isMobile) {
      const vp = page.viewportSize()!;
      const box = (await t.locator('.toast').boundingBox())!;
      const nav = (await page.locator('.bottom-nav').boundingBox())!;
      expect(box.x).toBeCloseTo(12, 0);
      expect(vp.width - (box.x + box.width)).toBeCloseTo(12, 0);
      expect(nav.y - (box.y + box.height)).toBeCloseTo(16, 0);
    }

    await t.getByRole('button', { name: 'Undo' }).click();
    await expect(t).toBeHidden();
    await expect(
      page.getByRole('button', { name: 'Stretch, not done today, 0 of 3 this week' }),
    ).toBeVisible();
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(2);
    const events = await readTable<{ action: string }>(page, 'checkin');
    expect(events.map((e) => e.action).sort()).toEqual(['add', 'remove']);
  });

  test('a page with the tick toast on it has no axe violations @laptop', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Stretch', often: 'Times a week' });
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expectNoAxeViolations(page);
  });

  test('unticking shows no toast, and the toast goes after 4 s', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Stretch', often: 'Times a week' });
    await row(page, 'Stretch').click();
    await expect(toast(page)).toContainText('Stretch done');
    await expect(toast(page)).toBeHidden({ timeout: 7000 });
    await row(page, 'Stretch').click();
    await page.waitForTimeout(400);
    await expect(toast(page)).toHaveCount(0);
  });

  test('the target-hit toast and signal count fire only on the tick that reaches it', async ({
    page,
  }) => {
    // Made on Monday, so the days before today belong to its week.
    await page.clock.setFixedTime(new Date('2026-11-30T10:00:00Z'));
    await page.goto('/');
    await addHabit(page, { name: 'Walk', often: 'Times a week' });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.reload();
    const id = await idOf(page, 'Walk');
    await page.goto(`/habits/${id}`);
    await page.getByRole('button', { name: 'Fewer' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('0 of 2 this week')).toBeVisible();

    const hit = page.locator('.habit-meta .num.hit');
    await row(page, 'Walk').click();
    await expect(toast(page)).toContainText('Walk done');
    await expect(toast(page)).toContainText('Not counting towards a goal yet');
    await expect(hit).toHaveCount(0);

    await page.getByRole('button', { name: /^Sat 5 December/ }).click();
    await row(page, 'Walk').click();
    await expect(toast(page)).toContainText('Weekly target hit');
    await expect(toast(page)).toContainText('Not counting towards a goal yet');
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(page.locator('.habit-meta .num')).toHaveText('2 of 2 this week');

    await page.getByRole('button', { name: /^Fri 4 December/ }).click();
    await row(page, 'Walk').click();
    await expect(toast(page)).toContainText('Walk done for Friday');
    await expect(toast(page)).not.toContainText('Weekly target hit');
    await expect(hit).toHaveCount(0);
  });

  test('the count turns signal on the tick that hits the target', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Walk', often: 'Times a week' });
    await page.goto(`/habits/${await idOf(page, 'Walk')}`);
    for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Fewer' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await row(page, 'Walk').click();
    await expect(page.locator('.habit-meta .num.hit')).toHaveText('1 of 1 this week');
    const color = await page
      .locator('.habit-meta .num.hit')
      .evaluate((el) => getComputedStyle(el).color);
    expect(color).toBe('rgb(200, 41, 15)');
  });
});

test.describe('Editor validation', () => {
  test('an empty name shows the designed error and links it to the field', async ({ page }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('   ');
    await page.getByRole('button', { name: 'Save habit' }).click();
    const name = page.getByLabel('Name');
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toBeFocused();
    const err = page.locator('#he-name-err');
    await expect(err).toHaveText('Give the habit a name, like “Read 20 pages”.');
    await expect(err.locator('svg')).toBeVisible();
    await expect(name).toHaveAttribute('aria-describedby', 'he-name-err');
    expect(await name.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('3px');
    await expectNoAxeViolations(page);
    await name.fill('Read');
    await expect(err).toHaveCount(0);
    expect(await readTable(page, 'habit')).toHaveLength(0);
  });

  test('set days with no days blocks Save, thickens the border and focuses the group', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Lift');
    await page.getByRole('button', { name: 'Set days' }).click();
    const days = page.getByRole('group', { name: 'Days' });
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
      await days.getByRole('button', { name: d }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.locator('#he-days-err')).toHaveText(
      'Pick at least one day, or choose Daily.',
    );
    await expect(days).toBeFocused();
    await expect(days).toHaveAttribute('aria-describedby', 'he-days-err');
    expect(
      await days
        .getByRole('button')
        .first()
        .evaluate((el) => getComputedStyle(el).borderTopWidth),
    ).toBe('3px');
    await expectNoAxeViolations(page);
    expect(await readTable(page, 'habit')).toHaveLength(0);
    await days.getByRole('button', { name: 'Saturday' }).click();
    await expect(page.locator('#he-days-err')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    const [schedule] = await readTable<Record<string, unknown>>(page, 'habit_schedule');
    expect(schedule).toMatchObject({ rule: 'set_days', days: [6] });
  });

  test('both errors show at once and focus goes to the name', async ({ page }) => {
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
      await page.getByRole('button', { name: d }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.locator('#he-name-err')).toBeVisible();
    await expect(page.locator('#he-days-err')).toBeVisible();
    await expect(page.getByLabel('Name')).toBeFocused();
  });

  test('captions say what counts, and only an existing habit adds the past-weeks sentence', async ({
    page,
  }) => {
    const past = 'Changes apply from today; past weeks keep the schedule they had.';
    await page.goto('/habits/new');
    const caption = page.locator('.hint').filter({ hasText: /count/ });
    await expect(caption).toHaveText('Every day of the week counts.');
    await page.getByRole('button', { name: 'Times a week' }).click();
    await expect(caption).toHaveText('Any 3 days count.');
    await page.getByRole('button', { name: 'Set days' }).click();
    await expect(caption).toHaveText('Only the days you pick count.');
    await expect(page.getByText(past)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Save habit' })).toBeVisible();

    await page.getByLabel('Name').fill('Walk');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await page.goto(`/habits/${await idOf(page, 'Walk')}`);
    await expect(page.locator('.hint').filter({ hasText: past })).toHaveText(
      `Only the days you pick count. ${past}`,
    );
    await expect(page.getByRole('button', { name: 'Save changes' })).toBeVisible();
    await page.getByRole('button', { name: 'Daily' }).click();
    await expect(page.locator('.hint').filter({ hasText: past })).toHaveText(
      `Every day of the week counts. ${past}`,
    );
  });

  test('day toggles are named by the full day, and name and cue stop at 200 characters', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    const days = page.getByRole('group', { name: 'Days' });
    await expect(days.getByRole('button')).toHaveText([
      'Mon',
      'Tue',
      'Wed',
      'Thu',
      'Fri',
      'Sat',
      'Sun',
    ]);
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'])
      await expect(days.getByRole('button', { name: d, exact: true })).toBeVisible();
    await expect(page.getByLabel('Name')).toHaveAttribute('maxlength', '200');
    await expect(page.getByLabel('When will you do it?')).toHaveAttribute('maxlength', '200');
  });

  test('a failed save shows a banner above Save, keeps the form and retries on the next tap', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const w = window as unknown as { failPut?: string };
        if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
        return put.apply(this, args);
      };
    });
    const fail = (name: string | null) =>
      page.evaluate((n) => ((window as unknown as { failPut?: string | null }).failPut = n), name);
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Walk');
    await page.getByLabel('When will you do it?').fill('After lunch');
    await fail('QuotaExceededError');
    await page.getByRole('button', { name: 'Save habit' }).click();
    const banner = page.getByRole('alert');
    await expect(banner).toHaveText(
      'This habit wasn’t saved: this device is out of storage. Free up some space, then tap Save again.',
    );
    await expect(banner.getByRole('button')).toHaveCount(0);
    const [b, save] = await Promise.all([
      banner.boundingBox(),
      page.getByRole('button', { name: 'Save habit' }).boundingBox(),
    ]);
    expect(b!.y + b!.height).toBeLessThanOrEqual(save!.y + 1);
    await expect(page.getByLabel('Name')).toHaveValue('Walk');
    await expect(page.getByLabel('When will you do it?')).toHaveValue('After lunch');
    expect(await readTable(page, 'habit')).toHaveLength(0);
    await expectNoAxeViolations(page);

    await fail('InvalidStateError');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(banner).toHaveText(
      'This habit couldn’t be saved on this device. Tap Save to try again.',
    );
    await page.getByLabel('Name').fill('Walk far');
    await expect(banner).toHaveCount(0);

    await fail(null);
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    expect(await readTable(page, 'habit')).toHaveLength(1);
  });

  test('a failed archive shows a banner above Archive habit and can be retried', async ({
    page,
  }) => {
    await page.goto('/');
    await addHabit(page, { name: 'Walk', often: 'Daily' });
    await page.goto(`/habits/${await idOf(page, 'Walk')}`);
    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      const w = window as unknown as { failPut?: string | null };
      w.failPut = 'QuotaExceededError';
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'habit' && w.failPut) throw new DOMException('no', w.failPut);
        return put.apply(this, args);
      };
    });
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    const banner = page.getByRole('alert');
    await expect(banner).toHaveText(
      'This habit wasn’t archived: this device is out of storage. Free up some space, then try again.',
    );
    const [b, btn] = await Promise.all([
      banner.boundingBox(),
      page.getByRole('button', { name: 'Archive habit', exact: true }).boundingBox(),
    ]);
    expect(b!.y + b!.height).toBeLessThanOrEqual(btn!.y + 1);
    await page.evaluate(() => {
      (window as unknown as { failPut?: string | null }).failPut = 'InvalidStateError';
    });
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(banner).toHaveText(
      'This habit couldn’t be archived on this device. Tap Archive habit to try again.',
    );
    await page.evaluate(() => {
      (window as unknown as { failPut?: string | null }).failPut = null;
    });
    await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await expect(toast(page)).toContainText('Walk archived');
  });

  test('when local data cannot open, a full-screen state offers Try again and keeps Help', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const open = indexedDB.open.bind(indexedDB);
      if (sessionStorage.getItem('opened-once')) return;
      sessionStorage.setItem('opened-once', '1');
      indexedDB.open = (name: string, version?: number) => {
        if (name.startsWith('grithouse-')) throw new DOMException('blocked', 'SecurityError');
        return open(name, version);
      };
    });
    await page.goto('/');
    await expect(
      page.getByRole('heading', {
        level: 1,
        name: 'GritHouse can’t open your data in this browser.',
      }),
    ).toBeVisible();
    await expect(
      page.getByText(
        'Nothing has been deleted. This happens in a private window, when the device is out of storage, when the browser blocks site data, or while GritHouse is updating in another tab.',
      ),
    ).toBeVisible();
    await expect(
      page.getByText('Still stuck? Close other GritHouse tabs and windows, then try again.'),
    ).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Help' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expectNoAxeViolations(page);
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
  });
});

test.describe('Logging window', () => {
  test('6 days back can be logged and 7 days back is not offered', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-20T10:00:00Z'));
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily' });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.reload();
    const strip = page.getByRole('group', { name: 'This week' });
    await expect(strip.getByRole('button')).toHaveCount(7);
    await expect(strip.getByRole('button', { name: /^Sun 29 November/ })).toHaveCount(0);
    await strip.getByRole('button', { name: /^Mon 30 November/ }).click();
    await expect(page.getByText('You can log it until Sunday 6 Dec.')).toBeVisible();
    await page.getByRole('button', { name: /^Code, not done on Monday/ }).click();
    await expect.poll(async () => (await readTable(page, 'checkin')).length).toBe(1);
    const [c] = await readTable<{ local_date: string }>(page, 'checkin');
    expect(c!.local_date).toBe('2026-11-30');
    await page.getByRole('button', { name: 'Back to today' }).click();
    await expect(
      page.getByText('Missed a day? Tap it in the week strip to log it: any of the last 7 days.', {
        exact: false,
      }),
    ).toBeVisible();
  });
});

test.describe('Past day layout', () => {
  test('on a phone: strip, banner, then the label and title; the action is underlined', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily' });
    await page.getByRole('button', { name: /^Thu 3 December/ }).click();
    const [strip, banner, label, h1] = await Promise.all([
      page.getByRole('group', { name: 'This week' }).boundingBox(),
      page.locator('.banner.past').boundingBox(),
      page.getByText('3 days ago').boundingBox(),
      page.getByRole('heading', { level: 1, name: 'Thursday' }).boundingBox(),
    ]);
    expect(banner!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height - 1);
    expect(label!.y).toBeGreaterThanOrEqual(banner!.y + banner!.height - 1);
    expect(h1!.y).toBeGreaterThan(label!.y);
    expect(banner!.height).toBeGreaterThanOrEqual(52);
    const back = page.getByRole('button', { name: 'Back to today' });
    expect(await back.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('underline');
  });

  test('the banner is one row at 320 px, and at 200% text its action drops under the text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily' });
    await page.getByRole('button', { name: /^Thu 3 December/ }).click();
    for (const scale of ['100%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      const rects = await page.locator('.banner.past').evaluate((el) => {
        const r = (e: Element) => e.getBoundingClientRect();
        const b = r(el);
        return {
          bannerTop: b.top,
          bannerBottom: b.bottom,
          icon: r(el.querySelector('svg')!),
          text: r(el.querySelector('span')!),
          action: r(el.querySelector('button')!),
        };
      });
      expect(rects.text.left, scale).toBeGreaterThanOrEqual(rects.icon.right - 1);
      if (scale === '100%') {
        expect(rects.action.left, scale).toBeGreaterThanOrEqual(rects.text.right - 1);
        expect(rects.action.top, scale).toBeLessThan(rects.text.bottom);
      } else {
        // The 18em rule (P1-ReflowStates): too narrow for text and action side by side.
        expect(rects.action.top, scale).toBeGreaterThanOrEqual(rects.text.bottom - 1);
      }
      expect(rects.bannerBottom - rects.bannerTop, scale).toBeGreaterThanOrEqual(52);
      await expectNoHorizontalOverflow(page, scale);
    }
  });

  test('the laptop title is 56 px @laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await page.goto('/');
    await addHabit(page, { name: 'Code', often: 'Daily' });
    await page.getByRole('button', { name: /^Thu 3 December/ }).click();
    const h1 = page.getByRole('heading', { level: 1, name: 'Thursday' });
    expect(await h1.evaluate((el) => getComputedStyle(el).fontSize)).toBe('56px');
    const [title, strip, banner] = await Promise.all([
      h1.boundingBox(),
      page.getByRole('group', { name: 'This week' }).boundingBox(),
      page.locator('.banner.past').boundingBox(),
    ]);
    expect(strip!.y).toBeGreaterThan(title!.y);
    expect(banner!.y).toBeGreaterThan(strip!.y);
  });
});

test.describe('Large text', () => {
  test('day toggles keep their full words in 44 px cells at 390 and 320 px at 200% text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      await page.goto('/habits/new');
      await page.getByRole('button', { name: 'Set days' }).click();
      for (const scale of ['100%', '200%']) {
        await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
        const days = page.getByRole('group', { name: 'Days' }).getByRole('button');
        await expect(days).toHaveCount(7);
        const cells = await days.evaluateAll((buttons) =>
          buttons.map((b) => ({
            fits: b.scrollWidth <= b.clientWidth,
            h: b.getBoundingClientRect().height,
            text: b.textContent,
          })),
        );
        for (const c of cells) {
          expect(c.fits, `${c.text} at ${width} px, ${scale}`).toBe(true);
          expect(c.h).toBeGreaterThanOrEqual(44);
        }
        expect(cells.map((c) => c.text)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
        await expectNoHorizontalOverflow(page, `${width} px ${scale}`);
      }
    }
  });

  test('day toggles sit seven across when the row is 21em wide, otherwise four then three', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    const rows = async () =>
      page
        .getByRole('group', { name: 'Days' })
        .getByRole('button')
        .evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().top)));
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    expect(new Set(await rows()).size).toBe(1);
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    const tops = await rows();
    expect(tops.slice(0, 4).every((t) => t === tops[0])).toBe(true);
    expect(tops.slice(4).every((t) => t === tops[4])).toBe(true);
    expect(tops[4]).toBeGreaterThan(tops[0]!);
  });

  test('day toggles are exactly 4 + 3 below 21em at 320 px, at 100% and 200% text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto('/habits/new');
    await page.getByRole('button', { name: 'Set days' }).click();
    for (const scale of ['100%', '200%']) {
      await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
      const tops = await page
        .getByRole('group', { name: 'Days' })
        .getByRole('button')
        .evaluateAll((b) => b.map((x) => Math.round(x.getBoundingClientRect().top)));
      const lines = [...new Set(tops)];
      expect(lines, scale).toHaveLength(2);
      expect(
        tops.filter((t) => t === lines[0]),
        scale,
      ).toHaveLength(4);
      expect(
        tops.filter((t) => t === lines[1]),
        scale,
      ).toHaveLength(3);
    }
  });

  test('the colour mark and the sync sheet icon sit on the first line of a wrapped text', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'phone layout only');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');
    await addHabit(page, {
      name: 'A habit with a rather long name that has to wrap onto lines',
      often: 'Daily',
    });
    await page.addStyleTag({ content: 'html { font-size: 200%; }' });
    const mark = await page.locator('.habit-name').evaluate((el) => {
      const swatch = el.querySelector('.swatch')!.getBoundingClientRect();
      const line = parseFloat(getComputedStyle(el).lineHeight);
      return { centre: swatch.top + swatch.height / 2 - el.getBoundingClientRect().top, line };
    });
    expect(mark.centre).toBeLessThanOrEqual(mark.line);

    await page.getByTestId('sync-pill').filter({ visible: true }).click();
    const sheet = await page.getByRole('dialog').evaluate((el) => {
      const icon = el.querySelector('.sheet-title svg')!.getBoundingClientRect();
      const title = el.querySelector('.sheet-title h2')!;
      const box = title.getBoundingClientRect();
      return {
        centre: icon.top + icon.height / 2 - box.top,
        line: parseFloat(getComputedStyle(title).lineHeight),
      };
    });
    expect(sheet.centre).toBeLessThanOrEqual(sheet.line);
    expect(sheet.centre).toBeGreaterThan(0);
  });
});
