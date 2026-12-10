import { expect, test, type Page } from '@playwright/test';
import { expectGame, setGame } from './game-level';
import { formatHlc } from '../src/core/hlc';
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

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function addHabit(page: Page, name: string, weekly = true) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (weekly) await page.getByRole('button', { name: 'Times a week', exact: true }).click();
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(h1(page, 'Today')).toBeVisible();
}

let seq = 0;
/** Rows straight into IndexedDB: the app has no other way to make history in a test. */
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

const events = async (page: Page, kind: string) =>
  (await readTable<{ kind: string; ref_id: string; local_date: string }>(page, 'activity_event'))
    .filter((e) => e.kind === kind)
    .map((e) => e.ref_id)
    .sort();

/** One habit that began in November, so this week (30 Nov to 6 Dec) was picked for quests. */
async function habitFromNovember(page: Page, name = 'Read', weekly = true) {
  await addHabit(page, name, weekly);
  await patchRows(page, 'habit_schedule', { effective_from: '2026-11-01' });
  await page.goto('/');
  const [habit] = await readTable<{ id: string }>(page, 'habit');
  return habit!.id;
}

const tick = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name},`) });

test.describe('Achievements (M12)', () => {
  test('an unlock joins the tick toast, is recorded once and shows on the page @laptop', async ({
    page,
  }) => {
    await addHabit(page, 'Read');
    await tick(page, 'Read').click();
    await expect(toast(page)).toContainText('Achievement · First tick');
    await expect.poll(() => events(page, 'achievement_unlocked')).toEqual(['first-tick']);

    await page.goto('/achievements');
    await expect(h1(page, 'Achievements')).toBeVisible();
    await expect(page.getByText('1 of 17').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Milestones you’ve passed. They can’t be lost.')).toBeVisible();
    const tile = page.getByRole('button', { name: 'First tick, earned 6 December' });
    await expect(tile).toContainText('New');
    await expect(tile).toContainText('6 Dec');
    await expect(page.getByRole('button', { name: '1,000 ticks, not yet' })).toContainText(
      '1 of 1,000',
    );
    await expectNoAxeViolations(page);
    await expectNoHorizontalOverflow(page);

    await tile.click();
    const sheet = page.getByRole('dialog', { name: 'First tick' });
    await expect(sheet).toContainText('Tick a habit for the first time.');
    await expect(sheet).toContainText('Earned Sun 6 Dec.');
    await expectNoAxeViolations(page);
    await sheet.getByRole('button', { name: /^Close/ }).click();
    await expect(sheet).toHaveCount(0);

    // "New" clears once the page has been shown on this device.
    await page.reload();
    await expect(
      page.getByRole('button', { name: 'First tick, earned 6 December' }),
    ).not.toContainText('New');
    expect(await events(page, 'achievement_unlocked')).toEqual(['first-tick']);
  });

  test('past history unlocks at once and is announced as one line with See', async ({ page }) => {
    await habitFromNovember(page, 'Read', false);
    const [habit] = await readTable<{ id: string }>(page, 'habit');
    const days = [
      '2026-11-29',
      '2026-11-30',
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
    ];
    await putRows(
      page,
      'checkin',
      days.map((d) => ({ habit_id: habit!.id, local_date: d, value: 1, action: 'add' })),
    );
    await page.reload();
    await expect(toast(page)).toContainText(/\d+ achievements earned/);
    await toast(page).getByRole('link', { name: 'See' }).click();
    await expect(h1(page, 'Achievements')).toBeVisible();
    // Each is dated the day the log earned it, not the day it was noticed.
    await expect(
      page.getByRole('button', { name: 'First tick, earned 29 November' }),
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'First 7-day run, earned 5 December' }),
    ).toBeVisible();
    const keys = await events(page, 'achievement_unlocked');
    expect(keys).toEqual(expect.arrayContaining(['first-tick', 'run-7']));
    // Settling again writes nothing twice.
    await page.reload();
    await expect(h1(page, 'Achievements')).toBeVisible();
    expect(await events(page, 'achievement_unlocked')).toEqual(keys);
  });

  test('with the game off the page says so, and unlocks are recorded without a word', async ({
    page,
  }) => {
    await addHabit(page, 'Read');
    await page.goto('/settings');
    await setGame(page, 'Off');
    await expectGame(page, 'Off');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/');
    await tick(page, 'Read').click();
    await expect.poll(() => events(page, 'achievement_unlocked')).toEqual(['first-tick']);
    await expect(toast(page)).not.toContainText('Achievement');
    await page.goto('/achievements');
    await expect(page.getByText('Achievements show when the game is on.')).toBeVisible();
    await page.getByRole('link', { name: 'Game settings' }).click();
    await expect(h1(page, 'Settings')).toBeVisible();
    await page.goto('/more');
    await expect(page.getByRole('link', { name: /^Achievements/ })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Quests/ })).toHaveCount(0);
    // On again: it shows, and nothing was lost.
    await page.goto('/settings');
    await setGame(page, 'Subtle');
    await expectGame(page, 'Subtle');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(2);
    await page.goto('/achievements');
    await expect(page.getByRole('button', { name: 'First tick, earned 6 December' })).toBeVisible();
  });

  test('More lists Quests and Achievements with their counts, and Help answers', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'More is the phone’s door to these pages');
    await addHabit(page, 'Read');
    await tick(page, 'Read').click();
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'More' })
      .click();
    await expect(page.getByRole('link', { name: /^Achievements/ })).toContainText('1 of 17');
    await page.getByRole('link', { name: /^Achievements/ }).click();
    await expect(h1(page, 'Achievements')).toBeVisible();
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }),
    ).toHaveAttribute('aria-current', 'page');
    await page.getByRole('button', { name: /^Help/ }).first().click();
    const help = page.getByRole('dialog', { name: /^Help/ });
    await expect(help).toContainText('What are achievements?');
    await expect(help).toContainText('Can I lose one?');
    await expect(help).toContainText('Why does 100 days show 61?');
  });

  test('the page reflows at 320px with 200% text, one tile across, no split words', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await addHabit(page, 'Read');
    await tick(page, 'Read').click();
    await expect.poll(() => events(page, 'achievement_unlocked')).toEqual(['first-tick']);
    await page.goto('/achievements');
    await expect(h1(page, 'Achievements')).toBeVisible();
    await largeText(page);
    await expectNoHorizontalOverflow(page, 'achievements 200%');
    expect(await splitWords(page)).toEqual([]);
    const tiles = page.locator('.ach-tile');
    const a = await tiles.nth(0).boundingBox();
    const b = await tiles.nth(1).boundingBox();
    expect(b!.y).toBeGreaterThan(a!.y);
    await expectNoAxeViolations(page);
  });
});

test.describe('Weekly quests (M12)', () => {
  test('finishing a quest pays once, joins the toast, and an undo keeps it @laptop', async ({
    page,
    isMobile,
  }) => {
    const id = await habitFromNovember(page);
    await putRows(page, 'meta', [{ key: 'level_seen', value: 2 }]);
    await putRows(
      page,
      'checkin',
      ['2026-12-04', '2026-12-05'].map((d) => ({
        habit_id: id,
        local_date: d,
        value: 1,
        action: 'add',
      })),
    );
    await page.reload();
    // A first-time look settles what the two ticks earn: nothing finishes yet.
    await page.goto('/quests');
    await expect(h1(page, 'This week’s quests')).toBeVisible();
    await expect(page.getByText('30 Nov – 6 Dec · ends Sunday')).toBeVisible();
    await expect(
      page.getByText('Optional. Picked from your own habits at the start of each week.'),
    ).toBeVisible();
    await expect(page.locator('.quest-card', { hasText: 'Read on 3 days' })).toContainText(
      '2 of 3 days',
    );
    await expect(page.locator('.quest-card', { hasText: 'Log mood on 7 days' })).toContainText(
      'Can’t be reached this week',
    );
    await expectNoAxeViolations(page);
    await expectNoHorizontalOverflow(page);

    await page.goto('/');
    await tick(page, 'Read').click();
    await expect(toast(page)).toContainText('Quest done · Read on 3 days');
    await expect(toast(page)).toContainText('+110 XP');
    await expect.poll(() => events(page, 'quest_completed')).toEqual(['2026-11-30:habit']);

    // Undo takes the tick back and nothing else: the quest stays done and its XP stays.
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(tick(page, 'Read')).toHaveAttribute('aria-pressed', 'false');
    expect(await events(page, 'quest_completed')).toEqual(['2026-11-30:habit']);
    await page.goto('/quests');
    const card = page.locator('.quest-card', { hasText: 'Read on 3 days' });
    await expect(card).toContainText('Done · +50 XP');
    await expect(card).toHaveClass(/done/);
    // Finished once: nothing more is written by looking again.
    await page.reload();
    await expect(h1(page, 'This week’s quests')).toBeVisible();
    expect(await events(page, 'quest_completed')).toEqual(['2026-11-30:habit']);

    // Results lists the week's finished quest and what it unlocked (#203).
    await page.goto('/results');
    await expect(page.getByText('1 of 2 done').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Done · +50 XP').filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText('First tick').filter({ visible: true }).first()).toBeVisible();
    // The review of this week raises its own toast: axe waits for its slide to end.
    await expect(toast(page)).toContainText('First weekly review');
    await page.waitForTimeout(500);
    await page.getByRole('link', { name: 'Export' }).scrollIntoViewIfNeeded();
    await expectNoAxeViolations(page);
    if (!isMobile) {
      const side = page.getByRole('navigation').first();
      await expect(side.getByRole('link', { name: 'Quests' })).toBeVisible();
      await expect(side.getByRole('link', { name: 'Achievements' })).toBeVisible();
    }
  });

  test('a new account is told when its first quests come, and Help answers', async ({ page }) => {
    await addHabit(page, 'Read');
    await page.goto('/quests');
    await expect(page.getByText('Your first quests come on Monday.')).toBeVisible();
    await page.getByRole('button', { name: /^Help/ }).first().click();
    const help = page.getByRole('dialog', { name: /^Help/ });
    await expect(help).toContainText('What is a quest?');
    await expect(help).toContainText('Do I have to do them?');
    await expect(help).toContainText('What if I don’t finish?');
    await expect(help).toContainText('When do new ones come?');
  });

  test('with no habit the page says so and offers one', async ({ page }) => {
    await page.goto('/quests');
    await expect(page.getByText('No quests this week.', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Add a habit' }).click();
    await expect(h1(page, 'New habit')).toBeVisible();
  });

  test('Full puts the closest quest on Today, and it opens the page @laptop', async ({ page }) => {
    await habitFromNovember(page);
    await page.goto('/settings');
    await setGame(page, 'Full');
    await expectGame(page, 'Full');
    await expect.poll(async () => (await readTable(page, 'game_switch_event')).length).toBe(1);
    await page.goto('/');
    const card = page.locator('.quest-card.on-today').filter({ visible: true });
    await expect(card).toContainText('Quest');
    await expect(card).toContainText('+50 XP');
    await expect(card).toContainText(/\d of \d · 0 of 2 quests done/);
    // The card must not take the Today strip's 22 x 3 px progress mark (a shared class name once did).
    const box = (await card.boundingBox())!;
    expect(box.width).toBeGreaterThan(200);
    expect(box.height).toBeGreaterThan(70);
    await expectNoAxeViolations(page);
    await card.click();
    await expect(h1(page, 'This week’s quests')).toBeVisible();
    // Subtle: no card.
    await patchRows(page, 'user_settings', { game_intensity: 'subtle' });
    await page.goto('/');
    await expect(page.locator('.quest-card.on-today')).toHaveCount(0);
  });

  test('the cards reflow at 320px with 200% text, long names wrap', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await habitFromNovember(page, 'Practise Portuguese vocabulary every single morning');
    await page.goto('/quests');
    await expect(h1(page, 'This week’s quests')).toBeVisible();
    await expect(page.locator('.quest-card').first()).toBeVisible();
    await largeText(page);
    await expectNoHorizontalOverflow(page, 'quests 200%');
    expect(await splitWords(page)).toEqual([]);
    await expectNoAxeViolations(page);
  });

  test('a habit archived mid-week ends its quest without a word of blame', async ({ page }) => {
    const id = await habitFromNovember(page);
    await patchRows(
      page,
      'habit',
      {
        archived: true,
        field_hlc: {
          archived: formatHlc({
            physical: FIXED_NOW.getTime() - 3_600_000,
            counter: 0,
            node: 'seed',
          }),
        },
      },
      { id },
    );
    await page.goto('/quests');
    const ended = page.locator('.quest-card', { hasText: 'Read on' });
    await expect(ended).toContainText('Ended: its habit was archived.');
  });
});
