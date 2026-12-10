import { expect, test, type Page } from '@playwright/test';
import {
  expectFootClearOfNav,
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  seedSession,
  splitWords,
} from './helpers';

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const brand = (page: Page) =>
  page.locator('.sidebar-brand, .topbar-left .label').filter({ visible: true }).first();
const mood = (page: Page) => page.getByRole('group', { name: 'Mood' }).filter({ visible: true });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });

async function addHabit(page: Page, name: string) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

test.describe('hub name', () => {
  test('shows in the top bar and the title, resets with an empty field, and Undo brings it back', async ({
    page,
  }) => {
    await page.goto('/appearance/hub-name');
    await expect(page.getByLabel('Hub name', { exact: true })).toHaveValue('GritHouse');
    await page.getByLabel('Hub name', { exact: true }).fill('  Base camp  ');
    await save(page).click();
    await expect(toast(page)).toContainText('Hub name saved');
    await page.goto('/');
    await expect(page).toHaveTitle('Today · Base camp');
    await expect(brand(page)).toHaveText('Base camp');
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('');
    await save(page).click();
    await expect(toast(page)).toContainText('Hub name saved');
    await expect(page.getByLabel('Hub name', { exact: true })).toHaveValue('GritHouse');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByLabel('Hub name', { exact: true })).toHaveValue('Base camp');
    await page.reload();
    await expect(page.getByLabel('Hub name', { exact: true })).toHaveValue('Base camp');
  });

  test('typing stops at 30 characters and the counter shows 30 / 30', async ({ page }) => {
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('a'.repeat(31));
    await expect(page.getByLabel('Hub name', { exact: true })).toHaveValue('a'.repeat(30));
    await expect(page.getByText('30 / 30', { exact: true })).toBeVisible();
  });

  test('a long name stays on one line in the top bar', async ({ page }) => {
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('Supercalifragilistic hub name');
    await save(page).click();
    await page.goto('/');
    const b = brand(page);
    await expect(b).toHaveText('Supercalifragilistic hub name');
    expect((await b.boundingBox())!.height).toBeLessThan(40);
  });

  test('has no axe violations', async ({ page }) => {
    await page.goto('/appearance/hub-name');
    await expect(page.getByRole('heading', { level: 1, name: 'Hub name' })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test('@laptop shows the name in the sidebar head', async ({ page }) => {
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('Base camp');
    await save(page).click();
    await page.goto('/');
    await expect(brand(page)).toHaveText('Base camp');
    await expectNoAxeViolations(page);
  });
});

test.describe('tab names', () => {
  test('rename the tab, the title and the page heading; Help keeps the default', async ({
    page,
  }) => {
    await page.goto('/appearance/tab-names');
    await expect(page.getByLabel('Today', { exact: true })).toHaveValue('Today');
    await page.getByLabel('Today', { exact: true }).fill('Base');
    await save(page).click();
    await expect(toast(page)).toContainText('Names saved');
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Base' })).toBeVisible();
    await expect(page).toHaveTitle('Base · GritHouse');
    await expect(
      page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).getByRole('link', {
        name: 'Base',
      }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Help' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('dialog').first()).toContainText('Help · Today');
  });

  test('Reset clears one row, Reset all names saves at once with Undo', async ({ page }) => {
    await page.goto('/appearance/tab-names');
    await page.getByLabel('Goals', { exact: true }).fill('Aims');
    await page.getByLabel('Journal', { exact: true }).fill('Diary');
    await page.getByRole('button', { name: 'Reset Goals' }).click();
    await expect(page.getByLabel('Goals', { exact: true })).toHaveValue('Goals');
    await save(page).click();
    await page.getByRole('button', { name: 'Reset all names' }).click();
    await expect(toast(page)).toContainText('Names reset');
    await expect(page.getByLabel('Journal', { exact: true })).toHaveValue('Journal');
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByLabel('Journal', { exact: true })).toHaveValue('Diary');
  });

  test('Back with unsaved changes asks, and Leave goes back', async ({ page }) => {
    await page.goto('/appearance/tab-names');
    await page.getByLabel('Goals', { exact: true }).fill('Aims');
    await page.getByRole('link', { name: 'Back' }).click();
    await expect(page.getByText('Leave without saving?')).toBeVisible();
    await expect(page.getByText('Your changes on this page will be lost.')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByLabel('Goals', { exact: true })).toHaveValue('Aims');
    await page.getByRole('link', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Leave' }).click();
    await expect(page).toHaveURL(/\/appearance$/);
  });

  test('typing stops at 16 characters', async ({ page }) => {
    await page.goto('/appearance/tab-names');
    await page.getByLabel('Tasks', { exact: true }).fill('x'.repeat(17));
    await expect(page.getByLabel('Tasks', { exact: true })).toHaveValue('x'.repeat(16));
    await expect(page.getByText('16 / 16', { exact: true })).toBeVisible();
  });

  test('axe, and @laptop', async ({ page }) => {
    await page.goto('/appearance/tab-names');
    await expect(page.getByRole('heading', { level: 1, name: 'Tab names' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('level names', () => {
  test('saves a band name and keeps it after a reload; empty brings the default', async ({
    page,
  }) => {
    await page.goto('/appearance/level-names');
    await expect(page.getByLabel('Levels 5–6', { exact: true })).toHaveValue('Steady');
    await page.getByLabel('Levels 5–6', { exact: true }).fill('Finding my feet');
    await save(page).click();
    await expect(toast(page)).toContainText('Names saved');
    await page.reload();
    await expect(page.getByLabel('Levels 5–6', { exact: true })).toHaveValue('Finding my feet');
    await page.getByLabel('Levels 5–6', { exact: true }).fill('');
    await save(page).click();
    await expect(page.getByLabel('Levels 5–6', { exact: true })).toHaveValue('Steady');
  });

  test('axe', async ({ page }) => {
    await page.goto('/appearance/level-names');
    await expect(page.getByRole('heading', { level: 1, name: 'Level names' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

test.describe('mood words', () => {
  test('a custom word shows in the mood row and the sheet, and Undo brings the old one back', async ({
    page,
  }) => {
    await page.goto('/appearance/mood-words');
    await page.locator('#mw-3').fill('Fine');
    await save(page).click();
    await expect(toast(page)).toContainText('Mood words saved');
    await addHabit(page, 'Read');
    await expect(mood(page).getByRole('button', { name: '4, Fine' })).toBeVisible();
    await mood(page).getByRole('button', { name: '4, Fine' }).click();
    await expect(page.getByRole('dialog')).toContainText('Fine');
    await page.goto('/appearance/mood-words');
    await page.locator('#mw-3').fill('Good');
    await save(page).click();
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('#mw-3')).toHaveValue('Fine');
  });

  test('a repeated word is flagged on the later field and blocks Save', async ({ page }) => {
    await page.goto('/appearance/mood-words');
    await page.locator('#mw-1').fill('Rough');
    await expect(page.getByText('Each word needs to be different.')).toBeVisible();
    await save(page).click();
    await expect(toast(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Reset 2' }).click();
    await expect(page.getByText('Each word needs to be different.')).toHaveCount(0);
  });

  test('typing stops at 10 characters', async ({ page }) => {
    await page.goto('/appearance/mood-words');
    await page.locator('#ew-0').fill('abcdefghijkl');
    await expect(page.locator('#ew-0')).toHaveValue('abcdefghij');
  });

  test('axe', async ({ page }) => {
    await page.goto('/appearance/mood-words');
    await expect(page.getByRole('heading', { level: 1, name: 'Mood words' })).toBeVisible();
    await expectNoAxeViolations(page);
  });
});

for (const [width, scale] of [
  [320, '100%'],
  [320, '200%'],
  [412, '200%'],
] as const)
  test(`Today habit names break only a word wider than the column at ${width}px, ${scale} text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 700 });
    for (const name of [
      'Practise conversational Portuguese',
      'Counterrevolutionary reading',
      'Mindfulnessmeditation',
      'Supercalifragilisticexpialidocious',
    ]) {
      await page.goto('/habits/new');
      await page.getByLabel('Name').fill(name);
      await page.getByRole('button', { name: 'Daily', exact: true }).click();
      await page.getByRole('button', { name: 'Save habit' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    }
    await page.goto('/');
    await page.addStyleTag({ content: `html { font-size: ${scale}; }` });
    await expect(page.getByText('Practise conversational Portuguese')).toBeVisible();
    await expectNoHorizontalOverflow(page, `today ${width} ${scale}`);
    const over = await page.evaluate(() => {
      const out: string[] = [];
      for (const el of document.querySelectorAll('.habit-name-text')) {
        const box = el.getBoundingClientRect();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode())
          for (const m of (n.textContent ?? '').matchAll(/\S+/g)) {
            const r = document.createRange();
            r.setStart(n, m.index!);
            r.setEnd(n, m.index! + m[0].length);
            const rects = [...r.getClientRects()].filter((x) => x.width > 0);
            if (Math.max(...rects.map((x) => x.right)) > box.right + 0.5) out.push(m[0]);
          }
      }
      return out;
    });
    expect(over, 'a word runs past its column').toEqual([]);
    const split = await splitWords(page);
    expect(split).toEqual([]);
  });

test.describe('at 375px with 100% text', () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test('a long hub name and long tab names leave the pill and the + clear of each other', async ({
    page,
  }) => {
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('Morning Routines Headquarters');
    await save(page).click();
    await expect(toast(page)).toContainText('Hub name saved');
    await page.goto('/appearance/tab-names');
    for (const [row, name] of [
      ['Today', 'Morningroutines!'],
      ['Goals', 'Ambitionsmaster!'],
      ['Tasks', 'Responsibilities'],
      ['Journal', 'Introspectionss!'],
      ['More', 'Everythingelse!!'],
    ] as const)
      await page.getByLabel(row, { exact: true }).fill(name);
    await save(page).click();
    await expect(toast(page)).toContainText('Names saved');
    await page.goto('/');
    await expect(page.locator('.topbar-left .label')).toHaveText('Morning Routines Headquarters');
    const pill = page.getByTestId('sync-pill').filter({ visible: true });
    const plus = page.locator('.capture-btn').filter({ visible: true });
    await expect(pill).toBeVisible();
    await expect(plus).toBeVisible();
    const a = (await pill.boundingBox())!;
    const b = (await plus.boundingBox())!;
    const apart =
      a.x + a.width <= b.x ||
      b.x + b.width <= a.x ||
      a.y + a.height <= b.y ||
      b.y + b.height <= a.y;
    expect(apart, `pill ${JSON.stringify(a)} overlaps + ${JSON.stringify(b)}`).toBe(true);
    expect(a.x).toBeGreaterThanOrEqual(0);
    expect(a.x + a.width).toBeLessThanOrEqual(375);
    const clipped = await pill.evaluate((el) =>
      [el, ...el.querySelectorAll('*')].some((n) => n.scrollWidth > n.clientWidth + 1),
    );
    expect(clipped, 'the pill clips its content').toBe(false);
    await expectNoHorizontalOverflow(page, 'today at 375px');
    expect(await splitWords(page)).toEqual([]);
  });
});

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  for (const path of [
    '/appearance/hub-name',
    '/appearance/tab-names',
    '/appearance/level-names',
    '/appearance/mood-words',
  ]) {
    test(`${path} reflows with no split words and no sideways scroll`, async ({ page }) => {
      await page.goto(path);
      await largeText(page);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page, path);
      expect(await splitWords(page)).toEqual([]);
    });
  }

  test('sixteen-character tab names stay inside the screen in the title and the nav', async ({
    page,
  }) => {
    await page.goto('/appearance/tab-names');
    for (const [row, name] of [
      ['Today', 'Morningroutines!'],
      ['Goals', 'Ambitionsmaster!'],
      ['Tasks', 'Responsibilities'],
      ['Journal', 'Introspectionss!'],
      ['More', 'Everythingelse!!'],
    ] as const)
      await page.getByLabel(row, { exact: true }).fill(name);
    await save(page).click();
    await expect(toast(page)).toContainText('Names saved');
    await page.goto('/');
    await largeText(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Morningroutines!' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'today with sixteen-character tab names');
    await page.goto('/goals');
    await expect(page.getByRole('heading', { level: 1, name: 'Ambitionsmaster!' })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'goals with sixteen-character tab names');
    await expect(page.locator('.bottom-nav[data-stack]')).toBeVisible();
    for (const link of await page
      .getByRole('navigation', { name: 'Main' })
      .filter({ visible: true })
      .getByRole('link')
      .all()) {
      const box = (await link.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
    }
  });

  for (const long of [false, true]) {
    test(`the foot of Settings clears the nav at the end of the page${long ? ' with sixteen-character tab names' : ''}`, async ({
      page,
    }) => {
      if (long) {
        await page.goto('/appearance/tab-names');
        for (const [row, name] of [
          ['Today', 'Morningroutines!'],
          ['Goals', 'Ambitionsmaster!'],
          ['Tasks', 'Responsibilities'],
          ['Journal', 'Introspectionss!'],
          ['More', 'Everythingelse!!'],
        ] as const)
          await page.getByLabel(row, { exact: true }).fill(name);
        await save(page).click();
        await expect(toast(page)).toContainText('Names saved');
      }
      await page.goto('/settings');
      await largeText(page);
      await expect(page.getByText('Export everything')).toBeVisible();
      await expect(page.locator('.section-head .label', { hasText: 'Journal' })).toBeVisible();
      if (long) await expect(page.locator('.bottom-nav[data-stack]')).toBeVisible();
      await expectFootClearOfNav(page, long ? 'long tab names' : 'default tab names');
    });
  }

  for (const zoom of [false, true]) {
    test(`Tab on Today never lands behind the stacked nav and a habit name keeps its words${zoom ? ' at 200%' : ''}`, async ({
      page,
    }) => {
      await page.goto('/appearance/tab-names');
      for (const [row, name] of [
        ['Today', 'Morningroutines!'],
        ['Goals', 'Ambitionsmaster!'],
        ['Tasks', 'Responsibilities'],
        ['Journal', 'Introspectionss!'],
        ['More', 'Everythingelse!!'],
      ] as const)
        await page.getByLabel(row, { exact: true }).fill(name);
      await save(page).click();
      await expect(toast(page)).toContainText('Names saved');
      for (const habit of [
        'Practise conversational Portuguese',
        'Stretch',
        'Read',
        'Walk',
        'Water',
        'Write',
        'Floss',
      ]) {
        await page.goto('/habits/new');
        await page.getByLabel('Name').fill(habit);
        await page.getByRole('button', { name: 'Daily', exact: true }).click();
        await page.getByRole('button', { name: 'Save habit' }).click();
        await expect(
          page.getByRole('heading', { level: 1, name: 'Morningroutines!' }),
        ).toBeVisible();
      }
      await page.goto('/');
      if (zoom) await largeText(page);
      await expect(page.getByText('Practise conversational Portuguese')).toBeVisible();
      await expect(page.locator('.bottom-nav[data-stack]')).toBeVisible();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        const hidden = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement | null;
          const nav = document.querySelector('.bottom-nav');
          if (!el || !nav || nav.contains(el) || el === document.body) return false;
          const a = el.getBoundingClientRect();
          const b = nav.getBoundingClientRect();
          return a.bottom > b.top && a.top < b.bottom;
        });
        expect(hidden, `focus #${i} is behind the nav`).toBe(false);
      }
    });
  }

  test('long names with no spaces stay inside the screen', async ({ page }) => {
    await page.goto('/appearance/hub-name');
    await page.getByLabel('Hub name', { exact: true }).fill('Supercalifragilisticexpiali');
    await save(page).click();
    await page.goto('/');
    await largeText(page);
    await expectNoHorizontalOverflow(page, 'today with a long hub name');
  });
});
