import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  seedSession,
} from './helpers';

// The 18em rule (components.md > Reflow at large text, P1-ReflowStates): a line that pairs text
// with a control keeps one line while it is 18em wide, otherwise the control drops under the text.

test.use({ timezoneId: 'Africa/Accra' });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await seedSession(page);
});

const toast = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });
const largeText = (page: Page) => page.addStyleTag({ content: 'html { font-size: 200%; }' });
// A toast slides in for 180 ms: measure once it stops.
const settle = (page: Page) => page.waitForTimeout(400);
const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;

async function addHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'Add a habit' }).filter({ visible: true }).click();
  await page.getByLabel('Name').fill(name);
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function deleteHabit(page: Page, name: string) {
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText('archived');
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: new RegExp(name) }).click();
  await page.getByRole('button', { name: 'Delete habit' }).click();
  await expect(toast(page)).toContainText('deleted');
}

test.describe('at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  test('the sync pill takes its own line under the label and Help, above the rule', async ({
    page,
  }) => {
    await page.goto('/settings');
    await largeText(page);
    const pill = page.getByTestId('sync-pill').filter({ visible: true });
    await expect(pill).toBeVisible();
    const label = await box(page.locator('.topbar .label'));
    const help = await box(page.locator('.topbar .help').last());
    const p = await box(pill);
    expect(p.y).toBeGreaterThanOrEqual(label.y + label.height - 1);
    expect(p.y).toBeGreaterThanOrEqual(help.y + help.height - 1);
    expect(p.height).toBeGreaterThanOrEqual(44);
    expect(p.x).toBeLessThanOrEqual(label.x + 1);
    const bar = await box(page.locator('.topbar'));
    expect(bar.y + bar.height).toBeGreaterThanOrEqual(p.y + p.height - 1);
    await expectNoHorizontalOverflow(page, 'top bar at 200%');
  });

  test('the delete toast puts Undo on its own line, right-aligned, whole', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await largeText(page);
    await deleteHabit(page, 'Meditate');
    const undo = toast(page).getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible();
    const t = await box(page.locator('.toast'));
    const line = await box(page.locator('.toast-line'));
    const u = await box(undo);
    expect(u.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
    expect(u.height).toBeGreaterThanOrEqual(44);
    expect(u.x + u.width).toBeGreaterThan(t.x + t.width - 24);
    expect(await undo.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(undo).toHaveText('Undo');
  });

  test('a not-saved toast with an action: icon, title and Close on the first row, the line full width, the action right-aligned below', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'habit' && (window as unknown as { failPut?: boolean }).failPut)
          throw new DOMException('no', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await deleteHabit(page, 'Meditate');
    await largeText(page);
    await page.evaluate(() => {
      (window as unknown as { failPut?: boolean }).failPut = true;
    });
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    const alert = page.getByRole('alert');
    await expect(alert).toContainText('is still deleted');
    await settle(page);
    const icon = await box(alert.locator('.toast-icon'));
    const title = await box(alert.locator('.toast-title'));
    const close = await box(alert.getByRole('button', { name: 'Close' }));
    const line = await box(alert.locator('.toast-line'));
    const action = await box(alert.getByRole('link', { name: 'Recently deleted' }));
    const t = await box(alert);
    // First row: icon, title and Close side by side.
    expect(Math.abs(icon.y - title.y)).toBeLessThan(12);
    expect(close.y).toBeLessThan(title.y + title.height);
    expect(close.x).toBeGreaterThan(title.x + title.width - 1);
    // The line runs the full width under them, and the action sits right-aligned below it.
    expect(line.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
    expect(line.x).toBeLessThanOrEqual(icon.x + 1);
    expect(action.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
    expect(action.x + action.width).toBeGreaterThan(t.x + t.width - 24);
    expect(action.height).toBeGreaterThanOrEqual(44);
  });

  test('Recently deleted rows stack Restore under the name and meta', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await deleteHabit(page, 'Meditate');
    await page.goto('/settings/deleted');
    await largeText(page);
    const name = await box(page.locator('.deleted-name'));
    const sub = await box(page.locator('.deleted-sub'));
    const restore = await box(page.getByRole('button', { name: 'Restore' }));
    expect(restore.y).toBeGreaterThanOrEqual(sub.y + sub.height - 1);
    expect(Math.abs(restore.x - name.x)).toBeLessThanOrEqual(1);
    expect(restore.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByText('Meditate', { exact: true })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'Recently deleted at 200%');
    await expectNoAxeViolations(page);
  });

  test('a banner with an action puts it under the text, right-aligned', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await page.getByRole('button', { name: /^Meditate,/ }).waitFor();
    await largeText(page);
    await page
      .getByRole('button', { name: /Sat 5 Dec|Fri 4 Dec/ })
      .first()
      .click();
    const banner = page.locator('.banner.past');
    await expect(banner).toBeVisible();
    const text = await box(banner.locator('> span'));
    const action = await box(banner.getByRole('button', { name: 'Back to today' }));
    expect(action.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
    const b = await box(banner);
    expect(action.x + action.width).toBeGreaterThan(b.x + b.width - 24);
  });
});

test.describe('on a phone at normal text', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('everything stays on one line', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    const label = await box(page.locator('.topbar .label'));
    const pill = await box(page.getByTestId('sync-pill').filter({ visible: true }));
    expect(Math.abs(pill.y + pill.height / 2 - (label.y + label.height / 2))).toBeLessThan(12);
    await deleteHabit(page, 'Meditate');
    const t = await box(page.locator('.toast'));
    const u = await box(toast(page).getByRole('button', { name: 'Undo' }));
    expect(u.y + u.height).toBeLessThanOrEqual(t.y + t.height);
    expect(u.y).toBeLessThan(t.y + 56);
  });

  test('the Recently deleted title is 40px', async ({ page }) => {
    await page.goto('/settings/deleted');
    const size = await page.locator('h1.display').evaluate((el) => getComputedStyle(el).fontSize);
    expect(size).toBe('40px');
  });
});

test('with every habit archived, All habits says so under an Active head with no count', async ({
  page,
}) => {
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await page.getByRole('link', { name: 'All habits' }).filter({ visible: true }).first().click();
  await page.getByRole('link', { name: /Meditate/ }).click();
  await page.getByRole('button', { name: 'Archive habit', exact: true }).click();
  await expect(toast(page)).toContainText('archived');
  await page.goto('/habits');
  await expect(page.getByText('No active habits.')).toBeVisible();
  await expect(
    page.getByText('Add one with +, or open an archived habit to bring it back.'),
  ).toBeVisible();
  const head = page.locator('.section-head').filter({ hasText: 'Active' });
  await expect(head).toHaveText('Active');
  await expectNoAxeViolations(page);
});

test('Help sits at the same place on laptop All habits, Settings and Recently deleted @laptop', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'laptop', 'a laptop layout');
  const helpX = async (path: string) => {
    await page.goto(path);
    const help = page.locator('.head-right .help').filter({ visible: true }).first();
    await expect(help).toBeVisible();
    const b = await box(help);
    return Math.round(b.x + b.width);
  };
  const a = await helpX('/habits');
  expect(await helpX('/settings')).toBe(a);
  expect(await helpX('/settings/deleted')).toBe(a);
  const column = await page.locator('.page-body.list-column').boundingBox();
  expect(column!.width).toBeLessThanOrEqual(720);
});

test('on a phone at normal text a not-saved toast keeps its action on its own line, under the text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addInitScript(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'habit' && (window as unknown as { failPut?: boolean }).failPut)
        throw new DOMException('no', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await page.goto('/');
  await addHabit(page, 'Meditate');
  await deleteHabit(page, 'Meditate');
  await page.evaluate(() => {
    (window as unknown as { failPut?: boolean }).failPut = true;
  });
  await toast(page).getByRole('button', { name: 'Undo' }).click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('is still deleted');
  await settle(page);
  const title = await box(alert.locator('.toast-title'));
  const line = await box(alert.locator('.toast-line'));
  const action = await box(alert.getByRole('link', { name: 'Recently deleted' }));
  expect(action.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
  // The title is never cut inside a word: it is as wide as its words need.
  expect(
    await alert.locator('.toast-title').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  ).toBe(true);
  expect(title.width).toBeGreaterThan(150);
});

test('laptop content starts at the top padding, with no gap row above it @laptop', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'laptop', 'a laptop layout');
  await page.goto('/habits');
  const title = await box(page.locator('.title-row').first());
  expect(title.y).toBeLessThanOrEqual(32 + 1);
});

for (const width of [412, 320]) {
  test(`not-saved toast spacing at ${width}px: the line 2px under the title, the action 44px at the foot, 10px under a line with no action`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.addInitScript(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        if (this.name === 'habit' && (window as unknown as { failPut?: boolean }).failPut)
          throw new DOMException('no', 'QuotaExceededError');
        return put.apply(this, args);
      };
    });
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await deleteHabit(page, 'Meditate');
    const fail = (on: boolean) =>
      page.evaluate((v) => {
        (window as unknown as { failPut?: boolean }).failPut = v;
      }, on);

    // With an action: Undo on the delete toast cannot be saved.
    await fail(true);
    await toast(page).getByRole('button', { name: 'Undo' }).click();
    let alert = page.getByRole('alert');
    await expect(alert).toContainText('is still deleted');
    await settle(page);
    let title = await box(alert.locator('.toast-title'));
    let line = await box(alert.locator('.toast-line'));
    const action = await box(alert.getByRole('link', { name: 'Recently deleted' }));
    const icon = await box(alert.locator('.toast-icon'));
    let t = await box(alert);
    // The design's toastError: 10px between icon and text; the action's text 14px from the right edge.
    expect(Math.abs(title.x - (icon.x + icon.width) - 10)).toBeLessThanOrEqual(1);
    expect(Math.abs(t.x + t.width - (action.x + action.width) - 4)).toBeLessThanOrEqual(1);
    expect(Math.abs(line.y - (title.y + title.height) - 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(action.y - (line.y + line.height))).toBeLessThanOrEqual(1);
    expect(action.height).toBeGreaterThanOrEqual(44);
    expect(Math.abs(t.y + t.height - (action.y + action.height))).toBeLessThanOrEqual(1);

    // Without one: Restore is still on screen, so it is the retry.
    await fail(false);
    await page.goto('/settings/deleted');
    await fail(true);
    await page.getByRole('button', { name: 'Restore' }).click();
    alert = page.getByRole('alert');
    await expect(alert).toContainText('is still deleted');
    await settle(page);
    await expect(alert.getByRole('link')).toHaveCount(0);
    title = await box(alert.locator('.toast-title'));
    line = await box(alert.locator('.toast-line'));
    t = await box(alert);
    expect(Math.abs(line.y - (title.y + title.height) - 2)).toBeLessThanOrEqual(1);
    expect(Math.abs(t.y + t.height - (line.y + line.height) - 10)).toBeLessThanOrEqual(1);
  });
}

test.describe('goals at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 700 } });
  const LONG = 'Exercise forty-eight times before the end of February twenty twenty-seven';

  async function setUp(page: Page) {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Workout');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill(LONG);
    await page.getByLabel('Target').fill('48');
    await page.getByLabel('Unit').fill('workouts');
    await page.getByLabel('Ends').fill('2027-02-28');
    await page.getByRole('checkbox', { name: /Workout/ }).check();
    await page.getByRole('button', { name: 'Create goal' }).click();
    await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    await expect(page.getByText('Each tick adds 1. Ends')).toBeVisible();
  }

  test('the list, detail, editor, link sheet and Today row wrap and never overflow', async ({
    page,
  }) => {
    await setUp(page);
    await largeText(page);
    await expectNoHorizontalOverflow(page, 'goal page');
    await expectNoAxeViolations(page);

    await page.goto('/goals');
    await largeText(page);
    await expect(page.getByRole('link', { name: new RegExp(LONG) })).toBeVisible();
    await expectNoHorizontalOverflow(page, 'goals list');

    await page.goto('/');
    await largeText(page);
    await expect(page.locator('.goal-line').first()).toContainText(LONG);
    await expectNoHorizontalOverflow(page, 'Today with a goal line');
    await page.getByRole('button', { name: /^Workout,/ }).click();
    await settle(page);
    await expectNoHorizontalOverflow(page, 'tick toast with a goal');

    await page.goto('/goals/new');
    await largeText(page);
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByText('Give the goal a name, like “Get fit by March”.')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'goal editor errors');
  });

  test('the link sheet and its states fit', async ({ page }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Workout');
    await page.getByRole('button', { name: 'Save habit' }).click();
    await page.getByRole('button', { name: 'Link to goal' }).click();
    await largeText(page);
    const sheet = page.getByRole('dialog', { name: 'Link “Workout”' });
    await expect(sheet.getByText('No goals yet.')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'link sheet, no goals');
    await sheet.getByRole('button', { name: 'Not now' }).click();
    await page.goto('/goals/new');
    await page.getByLabel('Goal', { exact: true }).fill(LONG);
    await page.getByLabel('Target').fill('5');
    await page.getByRole('button', { name: 'Create goal' }).click();
    await expect(page.getByRole('heading', { name: LONG }).first()).toBeVisible();
    await page.goto('/');
    await page.getByRole('button', { name: 'Link to goal' }).click();
    await largeText(page);
    await page.getByRole('button', { name: 'Link goals' }).click();
    await expect(page.getByText('Pick a goal to link, or tap Not now.')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'link sheet, nothing picked');
  });

  test('buttons, rows and segmented controls fit their own boxes', async ({ page }) => {
    await setUp(page);
    await page.goto('/');
    await page.getByRole('button', { name: /^Workout,/ }).click();
    await expect(toast(page)).toContainText('+1');
    await page.goto('/goals');
    await page.getByRole('link', { name: new RegExp(LONG) }).click();
    await expect(page.getByRole('button', { name: 'Mark achieved' })).toBeVisible();
    await largeText(page);
    await settle(page);
    const overflowing = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.goal-detail *, .segmented *, .type-cells *')]
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
          .map((el) => `${el.tagName}.${el.className}: ${el.textContent?.slice(0, 30)}`),
      );
    expect(await overflowing()).toEqual([]);
    await expect(page.locator('.moved-row').first()).toBeVisible();
    const row = await page
      .locator('.moved-row')
      .first()
      .evaluate((el) => {
        const kids = [...el.children].map((c) => c.getBoundingClientRect());
        return kids.map((r, i) =>
          kids
            .slice(i + 1)
            .every(
              (o) =>
                r.right <= o.left + 1 ||
                r.bottom <= o.top + 1 ||
                o.right <= r.left + 1 ||
                o.bottom <= r.top + 1,
            ),
        );
      });
    expect(row.every(Boolean)).toBe(true);

    await page.goto('/goals');
    await largeText(page);
    await settle(page);
    const filter = page.getByRole('group', { name: 'Show goals' });
    const tops = await filter
      .getByRole('button')
      .evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().top));
    expect(new Set(tops.map(Math.round)).size).toBe(3);
    expect(await overflowing()).toEqual([]);

    await page.goto('/goals/new');
    await largeText(page);
    await settle(page);
    const kind = page.getByRole('group', { name: 'How habits count' });
    const kindTops = await kind
      .getByRole('button')
      .evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().top));
    expect(new Set(kindTops.map(Math.round)).size).toBe(2);
    await expect(page.getByText('Consistency').first()).toBeVisible();
    // A stacked cell never breaks a word: its title is one line.
    const cells = await page
      .locator('.type-cells b')
      .evaluateAll((bs) =>
        bs.map((b) => [b.getBoundingClientRect().height, parseFloat(getComputedStyle(b).fontSize)]),
      );
    for (const [h, size] of cells!) expect(h).toBeLessThan(size! * 1.8);
    const widths = await page
      .locator('.type-cells > div')
      .evaluateAll((ds) => ds.map((d) => Math.round(d.getBoundingClientRect().width)));
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeGreaterThan(200);
    expect(await overflowing()).toEqual([]);
    await expectNoHorizontalOverflow(page, 'goal editor stacked');
  });
});

for (const [width, height, pct] of [
  [320, 700, 200],
  [360, 740, 150],
] as const) {
  test.describe(`goal page banners at ${width}px with ${pct}% text`, () => {
    test.use({ viewport: { width, height } });

    const idbPutDates = (page: Page) =>
      page.evaluate(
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

    async function goal(page: Page, target: string) {
      await page.goto('/habits/new');
      await page.getByLabel('Name').fill('Workout');
      await page.getByRole('button', { name: 'Save habit' }).click();
      await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
      await page.goto('/goals/new');
      await page.getByLabel('Goal', { exact: true }).fill('Get fit');
      await page.getByLabel('Target').fill(target);
      await page.getByRole('checkbox', { name: /Workout/ }).check();
      await page.getByRole('button', { name: 'Create goal' }).click();
      await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
    }

    async function checkBanner(page: Page, text: string, action: string) {
      await page.addStyleTag({ content: `html { font-size: ${pct}%; }` });
      await settle(page);
      const banner = page.locator('.banner').filter({ hasText: text });
      await expect(banner).toBeVisible();
      const span = banner.locator('> span');
      const t = await box(span);
      const b = await box(banner);
      expect(t.width, 'text column is not squeezed beside the action').toBeGreaterThan(
        b.width * 0.6,
      );
      const a = await box(
        banner.getByRole(action === 'Edit goal' ? 'link' : 'button', { name: action }),
      );
      expect(a.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
      const split = await span.evaluate((el) => {
        const words: string[] = [];
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          for (const m of (n.textContent ?? '').matchAll(/\S+/g)) {
            const r = document.createRange();
            r.setStart(n, m.index!);
            r.setEnd(n, m.index! + m[0].length);
            const tops = new Set([...r.getClientRects()].map((x) => Math.round(x.top)));
            if (tops.size > 1) words.push(m[0]);
          }
        }
        return words;
      });
      expect(split, 'no word is split').toEqual([]);
      await expectNoHorizontalOverflow(page, text);
    }

    test('the target-reached banner wraps with its action under the text', async ({ page }) => {
      await goal(page, '1');
      await page.goto('/');
      await page.getByRole('button', { name: /^Workout,/ }).click();
      await expect(toast(page)).toContainText('Target reached');
      await page.goto(page.url());
      await page.getByRole('link', { name: 'Goals' }).filter({ visible: true }).first().click();
      await page
        .getByRole('link', { name: /Get fit/ })
        .first()
        .click();
      await checkBanner(page, 'You’ve reached your target', 'Mark achieved');
    });

    test('the inverted-dates banner wraps with its action under the text', async ({ page }) => {
      await goal(page, '48');
      const url = page.url();
      await idbPutDates(page);
      await page.goto(url);
      await checkBanner(page, 'This goal ends before it starts', 'Edit goal');
    });
  });
}
