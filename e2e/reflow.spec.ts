import { expect, test, type Page } from '@playwright/test';
import {
  expectNoAxeViolations,
  expectNoHorizontalOverflow,
  FIXED_NOW,
  patchRows,
  readTable,
  seedSession,
  splitWords,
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

  test('a tick toast with an XP chip puts the chip and Undo on their own line, no word split', async ({
    page,
  }) => {
    await page.goto('/habits/new');
    await page.getByLabel('Name').fill('Stretch');
    await page.getByRole('button', { name: 'Times a week', exact: true }).click();
    await page.getByRole('button', { name: 'Fewer' }).click();
    await page.getByRole('button', { name: 'Fewer' }).click();
    await page.getByRole('button', { name: 'Save habit' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
    await largeText(page);
    await page.getByRole('button', { name: /^Stretch,/ }).click();
    const t = toast(page);
    await expect(t).toContainText('Weekly target hit');
    await expect(t.locator('.toast-xp')).toBeVisible();
    await page
      .locator('.toast')
      .evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
    const line = await box(page.locator('.toast-line'));
    const chip = await box(t.locator('.toast-xp'));
    const undo = await box(t.getByRole('button', { name: 'Undo' }));
    const toastBox = await box(page.locator('.toast'));
    expect(chip.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
    expect(undo.y).toBeGreaterThanOrEqual(line.y + line.height - 1);
    expect(Math.abs(chip.y + chip.height / 2 - (undo.y + undo.height / 2))).toBeLessThan(24);
    expect(chip.x).toBeLessThan(undo.x);
    expect(undo.x + undo.width).toBeGreaterThan(toastBox.x + toastBox.width - 24);
    expect(await splitWords(page)).toEqual([]);
  });

  test('the delete toast puts Undo on its own line, right-aligned, whole', async ({ page }) => {
    await page.goto('/');
    await addHabit(page, 'Meditate');
    await largeText(page);
    await deleteHabit(page, 'Meditate');
    const undo = toast(page).getByRole('button', { name: 'Undo' });
    await expect(undo).toBeVisible();
    await page
      .locator('.toast')
      .evaluate((el) => Promise.all(el.getAnimations().map((x) => x.finished)));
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
        [...document.querySelectorAll<HTMLElement>('.goal-detail *, .segmented *, .type-cards *')]
          // "This" is centred on its bar and may reach into the page gutter at the chart's edge.
          .filter((el) => !el.closest('.week-chart') && !el.querySelector('.wc-labels'))
          .filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0)
          .map((el) => `${el.tagName}.${el.className}: ${el.textContent?.slice(0, 30)}`),
      );
    expect(await overflowing()).toEqual([]);
    // The chart's "This" is centred on its bar and may reach past the chart into the page gutter, never off the screen.
    const thisRight = await page.locator('.wc-labels span.last').evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      return window.innerWidth - r.getBoundingClientRect().right;
    });
    expect(thisRight).toBeGreaterThanOrEqual(8);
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
    await expect(page.getByText('Consistency').filter({ visible: true }).first()).toBeVisible();
    // A stacked cell never breaks a word: its title is one line.
    const cells = await page
      .locator('.type-cards b')
      .evaluateAll((bs) =>
        bs.map((b) => [b.getBoundingClientRect().height, parseFloat(getComputedStyle(b).fontSize)]),
      );
    for (const [h, size] of cells!) expect(h).toBeLessThan(size! * 1.8);
    const widths = await page
      .locator('.type-cards button')
      .evaluateAll((ds) => ds.map((d) => Math.round(d.getBoundingClientRect().width)));
    expect(new Set(widths).size).toBe(1);
    expect(widths[0]).toBeGreaterThan(200);
    // Below 16em the two cards are the control: one group, two buttons, nothing else to tab through.
    await expect(page.locator('.type-seg')).toBeHidden();
    await expect(page.locator('.type-cells')).toBeHidden();
    const total = kind.getByRole('button', { name: /^Total/ });
    const consistency = kind.getByRole('button', { name: /^Consistency/ });
    await expect(kind.getByRole('button')).toHaveCount(2);
    await expect(total).toHaveAttribute('aria-pressed', 'true');
    await total.focus();
    await page.keyboard.press('Tab');
    await expect(consistency).toBeFocused();
    await page.keyboard.press('Space');
    await expect(consistency).toHaveAttribute('aria-pressed', 'true');
    await expect(total).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(total).toHaveAttribute('aria-pressed', 'true');
    expect(await overflowing()).toEqual([]);
    await expectNoHorizontalOverflow(page, 'goal editor stacked');
  });
});

// Goal screens: the fixtures below build every state the goal pages can be in.
const scaleTo = async (page: Page, pct: number) => {
  await page.evaluate((p) => {
    let el = document.getElementById('zz-scale');
    if (!el) {
      el = document.createElement('style');
      el.id = 'zz-scale';
      document.head.append(el);
    }
    el.textContent = `html { font-size: ${p}%; }`;
  }, pct);
  await settle(page);
};

async function newHabit(page: Page, name: string, days?: string[]) {
  await page.goto('/habits/new');
  await page.getByLabel('Name').fill(name);
  if (days) {
    await page.getByRole('button', { name: 'Set days' }).click();
    const group = page.getByRole('group', { name: 'Days' });
    for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) {
      const b = group.getByRole('button', { name: d });
      if (((await b.getAttribute('aria-pressed')) === 'true') !== days.includes(d)) await b.click();
    }
  }
  await page.getByRole('button', { name: 'Save habit' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

async function newGoal(
  page: Page,
  {
    name,
    target,
    habit,
    consistency = false,
  }: { name: string; target: string; habit?: string; consistency?: boolean },
) {
  await page.goto('/goals/new');
  await page.getByLabel('Goal', { exact: true }).fill(name);
  if (consistency) await page.getByRole('button', { name: 'Consistency', exact: true }).click();
  await page.getByLabel('Target').fill(target);
  if (habit) await page.getByRole('checkbox', { name: new RegExp(habit) }).check();
  await page.getByRole('button', { name: 'Create goal' }).click();
  await page.waitForURL(/\/goals\/[0-9a-f-]{36}$/);
}

const goalId = async (page: Page, name: string) =>
  (await readTable<{ id: string; name: string }>(page, 'goal')).find((g) => g.name === name)!.id;

const INVERTED = { starts_on: '2027-02-01', ends_on: '2027-01-01' };

async function tickToday(page: Page, habit: string) {
  await page.goto('/');
  await page.getByRole('button', { name: new RegExp(`^${habit},`) }).click();
  await expect(toast(page)).toContainText('+1');
}

for (const [width, height, pct] of [
  [320, 700, 200],
  [360, 740, 150],
  [412, 800, 100],
] as const) {
  test.describe(`every goal screen at ${width}px with ${pct}% text`, () => {
    test.use({ viewport: { width, height } });

    test('no word is split, and nothing runs off the page', async ({ page }) => {
      await newHabit(page, 'Workout');
      await newGoal(page, { name: 'Get fit by March', target: '48', habit: 'Workout' });
      await newGoal(page, { name: 'Gym weeks', target: '8', habit: 'Workout', consistency: true });
      await newGoal(page, { name: 'One and done', target: '1', habit: 'Workout' });
      await newGoal(page, { name: 'Wrong way round', target: '48' });
      await newGoal(page, { name: 'Wrong way linked', target: '48', habit: 'Workout' });
      await tickToday(page, 'Workout');
      await patchRows(page, 'goal', INVERTED, { name: 'Wrong way round' });
      await patchRows(page, 'goal', INVERTED, { name: 'Wrong way linked' });
      const names = [
        'Get fit by March',
        'Gym weeks',
        'One and done',
        'Wrong way round',
        'Wrong way linked',
      ];
      const urls = ['/', '/goals', '/goals/new'];
      for (const n of names) {
        const id = await goalId(page, n);
        urls.push(`/goals/${id}`, `/goals/${id}/edit`);
      }
      for (const url of urls) {
        await page.goto(url);
        await expect(page.getByRole('heading').first()).toBeVisible();
        await scaleTo(page, pct);
        expect(await splitWords(page), url).toEqual([]);
        await expectNoHorizontalOverflow(page, url);
      }
    });
  });
}

test.describe('goal page banners', () => {
  const sameRow = async (page: Page, text: string, action: string) => {
    const banner = page.locator('.banner').filter({ hasText: text }).filter({ visible: true });
    await expect(banner).toBeVisible();
    const b = await box(banner);
    const t = await box(banner.locator('> span'));
    const icon = await box(banner.locator('> svg').first());
    const a = await box(
      banner.getByRole(action === 'Edit goal' ? 'link' : 'button', { name: action }),
    );
    const band = (x: { y: number; height: number }) => [x.y, x.y + x.height];
    for (const x of [icon, a]) {
      expect(band(x)[0]!, 'shares the text band').toBeLessThan(band(t)[1]!);
      expect(band(x)[1]!, 'shares the text band').toBeGreaterThan(band(t)[0]!);
    }
    expect(icon.x).toBeLessThan(t.x);
    expect(a.x).toBeGreaterThan(t.x + t.width - 1);
    expect(b.x + b.width - (a.x + a.width), 'right-aligned').toBeLessThanOrEqual(16);
  };

  async function reachedGoal(page: Page) {
    await newHabit(page, 'Workout');
    await newGoal(page, { name: 'One and done', target: '1', habit: 'Workout' });
    await tickToday(page, 'Workout');
    await page.goto(`/goals/${await goalId(page, 'One and done')}`);
  }

  async function invertedGoal(page: Page) {
    await newHabit(page, 'Workout');
    await newGoal(page, { name: 'Wrong way round', target: '48' });
    await patchRows(page, 'goal', INVERTED, { name: 'Wrong way round' });
    await page.goto(`/goals/${await goalId(page, 'Wrong way round')}`);
  }

  test.describe('on a 412px phone at 100% text', () => {
    test.use({ viewport: { width: 412, height: 800 } });
    test('the action sits beside the text, on the right', async ({ page }) => {
      await reachedGoal(page);
      await sameRow(page, 'You’ve reached your target', 'Mark achieved');
    });
    test('the inverted banner keeps its action beside the text', async ({ page }) => {
      await invertedGoal(page);
      await sameRow(page, 'This goal ends before it starts', 'Edit goal');
    });
  });

  test('in the laptop pane the action sits beside the text @laptop', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'laptop layout only');
    await invertedGoal(page);
    await sameRow(page, 'This goal ends before it starts', 'Edit goal');
  });
});

test.describe('Fed by at 320px with 200% text', () => {
  test.use({ viewport: { width: 320, height: 800 } });

  test('Not counting, Counts from next week and No due day before it ends drop under the name', async ({
    page,
  }) => {
    await newHabit(page, 'Workout');
    await newHabit(page, 'Gym', ['Mon', 'Wed']);
    await newHabit(page, 'Swim', ['Wed', 'Fri']);
    await newGoal(page, { name: 'Wrong way linked', target: '48', habit: 'Workout' });
    await patchRows(page, 'goal', INVERTED, { name: 'Wrong way linked' });
    await newGoal(page, { name: 'Gym weeks', target: '8', habit: 'Gym', consistency: true });
    await newGoal(page, { name: 'Swim weeks', target: '8', habit: 'Swim', consistency: true });
    const swim = await goalId(page, 'Swim weeks');
    await patchRows(page, 'goal', { ends_on: '2026-12-01' }, { name: 'Swim weeks' });
    await patchRows(page, 'habit_goal_link', { linked_on: '2026-11-30' }, { goal_id: swim });
    for (const [goal, habit, figure] of [
      ['Wrong way linked', 'Workout', 'Not counting'],
      ['Gym weeks', 'Gym', 'Counts from next week'],
      ['Swim weeks', 'Swim', 'No due day before it ends'],
    ] as const) {
      await page.goto(`/goals/${await goalId(page, goal)}`);
      await scaleTo(page, 200);
      const row = page.locator('.habit-link').filter({ hasText: habit });
      await expect(row).toContainText(figure);
      expect(await splitWords(page, '.habit-link')).toEqual([]);
      const name = await box(row.locator('.habit-link-name'));
      const right = await box(row.locator('.habit-link-right'));
      expect(right.y, `${figure} sits under the name`).toBeGreaterThanOrEqual(
        name.y + name.height - 1,
      );
    }
  });
});

for (const [width, pct] of [
  [320, 100],
  [360, 150],
  [412, 100],
  [412, 125],
  [320, 200],
  [1280, 100],
  [1280, 200],
] as const) {
  test.describe(`per-week chart at ${width}px with ${pct}% text`, () => {
    test.use({ viewport: { width, height: 800 } });
    test(`edge labels stand against the chart's edges, the rest sit under their bars${width > 1000 ? ' @laptop' : ''}`, async ({
      page,
      isMobile,
    }) => {
      test.skip(width > 1000 && !!isMobile, 'a laptop layout');
      await newHabit(page, 'Workout');
      await newGoal(page, { name: 'Get fit by March', target: '48', habit: 'Workout' });
      await tickToday(page, 'Workout');
      await page.goto(`/goals/${await goalId(page, 'Get fit by March')}`);
      await scaleTo(page, pct);
      const labels = await page.evaluate(() => {
        const bars = [...document.querySelectorAll('.wc-bars i')].map((i) =>
          i.getBoundingClientRect(),
        );
        const spans = [...document.querySelectorAll('.wc-labels span')];
        const chart = spans[0]!.parentElement!.getBoundingClientRect();
        return spans
          .map((x, k) => ({ x, k }))
          .filter(
            ({ x }) =>
              (x.textContent ?? '').trim() &&
              getComputedStyle(x).display !== 'none' &&
              getComputedStyle(x).visibility !== 'hidden',
          )
          .map(({ x, k }) => {
            const r = document.createRange();
            r.selectNodeContents(x);
            const b = r.getBoundingClientRect();
            const bar = bars[k]!;
            const word = Math.max(
              ...(x.textContent ?? '')
                .trim()
                .split(/\s+/)
                .map((w) => {
                  const t = document.createElement('span');
                  t.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap';
                  t.textContent = w;
                  x.appendChild(t);
                  const wd = t.getBoundingClientRect().width;
                  t.remove();
                  return wd;
                }),
            );
            return {
              t: (x.textContent ?? '').trim(),
              edge: k === 0 ? 'first' : k === spans.length - 1 ? 'last' : 'mid',
              l: b.left,
              r: b.right,
              col: [bar.left, bar.right],
              chart: [chart.left, chart.right],
              word,
              off: Math.abs((b.left + b.right) / 2 - (bar.left + bar.right) / 2),
            };
          });
      });
      expect(labels.length).toBeGreaterThanOrEqual(2);
      expect(labels.at(-1)!.t).toBe('This');
      for (const l of labels) {
        expect(l.l, `${l.t} stays inside the chart on the left`).toBeGreaterThanOrEqual(
          l.chart[0]! - 0.5,
        );
        expect(l.r, `${l.t} stays inside the chart on the right`).toBeLessThanOrEqual(
          l.chart[1]! + 0.5,
        );
        if (l.edge === 'first')
          expect(l.l, `${l.t} starts at the chart's left edge`).toBeLessThanOrEqual(
            l.chart[0]! + 0.5,
          );
        if (l.edge === 'last')
          expect(l.r, `${l.t} ends at the chart's right edge`).toBeGreaterThanOrEqual(
            l.chart[1]! - 0.5,
          );
        if (l.edge === 'mid') {
          expect(l.off, `${l.t} is under its own bar`).toBeLessThanOrEqual(2);
          if (l.word <= l.col[1]! - l.col[0]!) {
            expect(l.l, `${l.t} stays in its column`).toBeGreaterThanOrEqual(l.col[0]! - 1);
            expect(l.r, `${l.t} stays in its column`).toBeLessThanOrEqual(l.col[1]! + 1);
          }
        }
      }
      for (let i = 1; i < labels.length; i++)
        expect(
          labels[i]!.l - labels[i - 1]!.r,
          `${labels[i - 1]!.t} / ${labels[i]!.t}`,
        ).toBeGreaterThanOrEqual(8);
    });
  });
}

for (const [width, pct, rows] of [
  [412, 100, 1],
  [390, 100, 1],
  [360, 100, 1],
  [360, 150, 2],
  [320, 100, 1],
  [320, 150, 2],
  [320, 200, 2],
] as const) {
  test.describe(`bottom nav at ${width}px with ${pct}% text`, () => {
    test.use({ viewport: { width, height: 740 } });

    test(`takes ${rows === 1 ? 'one row' : 'two rows'} and every label keeps its room`, async ({
      page,
    }) => {
      await newHabit(page, 'Workout');
      await page.goto('/');
      await scaleTo(page, pct);
      const links = page.locator('.bottom-nav a');
      await expect(links).toHaveCount(5);
      const items = await links.evaluateAll((as) =>
        as.map((a) => {
          const box = a.getBoundingClientRect();
          const text = [...a.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
          const r = document.createRange();
          r.selectNodeContents(text);
          const t = r.getBoundingClientRect();
          return {
            top: Math.round(box.top),
            w: box.width,
            h: box.height,
            left: t.left,
            right: t.right,
            label: (text.textContent ?? '').trim(),
            current: a.getAttribute('aria-current'),
          };
        }),
      );
      expect(items.map((i) => i.label)).toEqual(['Today', 'Goals', 'Tasks', 'Results', 'Settings']);
      expect(new Set(items.map((i) => i.top)).size, 'rows').toBe(rows);
      for (const i of items) {
        expect(i.h, `${i.label} height`).toBeGreaterThanOrEqual(44);
        expect(i.w, `${i.label} width`).toBeGreaterThanOrEqual(44);
        expect(i.left, `${i.label} from the left edge`).toBeGreaterThanOrEqual(8);
        expect(i.right, `${i.label} from the right edge`).toBeLessThanOrEqual(width - 8);
      }
      for (let n = 1; n < items.length; n++)
        if (items[n]!.top === items[n - 1]!.top)
          expect(
            items[n]!.left - items[n - 1]!.right,
            `${items[n - 1]!.label} / ${items[n]!.label}`,
          ).toBeGreaterThanOrEqual(8);
      expect(items.map((i) => i.current)).toEqual(['page', null, null, null, null]);
      expect(await splitWords(page, '.bottom-nav')).toEqual([]);
      if (rows === 2) {
        expect(items[0]!.top).toBe(items[2]!.top);
        expect(items[2]!.top).toBeLessThan(items[3]!.top);
        expect(items[3]!.top).toBe(items[4]!.top);
      }

      await page.goto('/goals');
      await expect(page.locator('.bottom-nav a[aria-current="page"]')).toHaveText('Goals');

      await page.goto('/');
      await scaleTo(page, pct);
      await page.getByRole('button', { name: /^Workout,/ }).click();
      await expect(toast(page)).toBeVisible();
      await settle(page);
      const navTop = (await box(page.locator('.bottom-nav'))).y;
      const toastBox = await box(page.locator('.toast'));
      expect(
        navTop - (toastBox.y + toastBox.height),
        'toast sits above the nav',
      ).toBeGreaterThanOrEqual(15);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.mouse.wheel(0, 3000);
      await settle(page);
      const last = await page.evaluate(() => {
        const nav = document.querySelector('.bottom-nav')!.getBoundingClientRect().top;
        const list = [...document.querySelectorAll('main *')].filter(
          (e) => e.getBoundingClientRect().height > 0,
        );
        return { nav, bottom: Math.max(...list.map((e) => e.getBoundingClientRect().bottom)) };
      });
      expect(last.bottom, 'content ends above the nav').toBeLessThanOrEqual(last.nav + 1);
    });
  });
}

test.describe('keyboard focus and the dock', () => {
  test('no focused element hides behind the one- or two-row nav at 200% text', async ({ page }) => {
    test.setTimeout(120_000);
    for (const n of ['Walk', 'Read', 'Stretch', 'Water', 'Journal', 'Meditate', 'Guitar', 'Call'])
      await newHabit(page, n);
    for (const [width, pct] of [
      [320, 200],
      [360, 200],
      [412, 200],
    ] as const) {
      await page.setViewportSize({ width, height: 740 });
      for (const route of ['/', '/habits']) {
        await page.goto(route);
        await scaleTo(page, pct);
        await page.evaluate(() => window.scrollTo(0, 0));
        for (let i = 0; i < 40; i++) {
          await page.keyboard.press('Tab');
          const f = await page.evaluate(() => {
            const a = document.activeElement as HTMLElement | null;
            if (!a || a === document.body || a.closest('.dock')) return null;
            return {
              name: (a.getAttribute('aria-label') || a.textContent || a.tagName)
                .trim()
                .slice(0, 24),
              bottom: a.getBoundingClientRect().bottom,
              dockTop: document.querySelector('.dock')!.getBoundingClientRect().top,
            };
          });
          if (f)
            expect(f.bottom, `${f.name} at ${width}/${pct}% on ${route}`).toBeLessThanOrEqual(
              f.dockTop + 0.5,
            );
        }
      }
    }
  });
});

test.describe('sign-in address', () => {
  test('emptying the filled address and typing a new one leaves only the new one', async ({
    context,
  }) => {
    const page = await context.newPage();
    await seedSession(page, { withSession: false });
    await page.addInitScript(() =>
      localStorage.setItem(
        'gh.session-ended',
        JSON.stringify({ email: 'old@example.test', waiting: 2 }),
      ),
    );
    await page.goto('/');
    const email = page.getByLabel('Email');
    await expect(email).toHaveValue('old@example.test');
    await email.fill('');
    await email.pressSequentially('new@example.test');
    await expect(email).toHaveValue('new@example.test');
  });

  test('emptying a pending address does not bring the note address back', async ({ context }) => {
    const page = await context.newPage();
    await seedSession(page, { withSession: false });
    await page.addInitScript(() => {
      localStorage.setItem(
        'gh.session-ended',
        JSON.stringify({ email: 'me@example.test', waiting: 3 }),
      );
      localStorage.setItem('gh.pending-email', 'old.pending@example.test');
      localStorage.setItem('gh.pending-sent-at', String(Date.now() - 20 * 60 * 1000));
    });
    await page.goto('/');
    const email = page.getByLabel('Email');
    await expect(email).toHaveValue('old.pending@example.test');
    await email.fill('');
    await page.waitForTimeout(300);
    await expect(email).toHaveValue('');
    await email.pressSequentially('new@example.test');
    await expect(email).toHaveValue('new@example.test');
  });
});

test('the goal pane follows L1-Goals at 1280: sidebar 220, chart beside What moved it @laptop', async ({
  page,
  isMobile,
}) => {
  test.skip(!!isMobile, 'a laptop layout');
  await newHabit(page, 'Workout');
  await newGoal(page, { name: 'Get fit by March', target: '48', habit: 'Workout' });
  await tickToday(page, 'Workout');
  await page.goto('/goals');
  await expect(page.locator('.wc-labels')).toBeVisible();
  const g = await page.evaluate(() => {
    const r = (s: string) => document.querySelector(s)!.getBoundingClientRect();
    const blocks = [...document.querySelectorAll('.gd-cols > .gd-block')].map((e) =>
      e.getBoundingClientRect(),
    );
    return {
      sidebar: r('.sidebar').width,
      pane: r('.gd-cols').width,
      chart: r('.week-chart').width,
      blocks: blocks.map((b) => ({ left: b.left, top: b.top, width: b.width })),
    };
  });
  expect(Math.round(g.sidebar)).toBe(220);
  expect(g.pane).toBeGreaterThanOrEqual(552);
  expect(g.blocks.length).toBeGreaterThanOrEqual(2);
  expect(Math.abs(g.blocks[0]!.top - g.blocks[1]!.top)).toBeLessThan(2);
  expect(g.blocks[1]!.left).toBeGreaterThan(g.blocks[0]!.left + g.chart);
  expect(g.chart).toBeGreaterThan(256);
  expect(g.chart / 16).toBeLessThan(19);
  const labels = page.locator('.wc-labels span').filter({ visible: true });
  await expect(labels.filter({ hasText: '23 Nov' })).toHaveCount(0);
  await expect(labels.filter({ hasText: 'This' })).toHaveCount(1);
});
