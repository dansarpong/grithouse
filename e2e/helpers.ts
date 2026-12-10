import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const SUPABASE_URL = process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321';
export const USER = { id: '0190aaaa-0000-7000-8000-0000000000aa', email: 'me@example.test' };

/**
 * Puts a not-yet-expired session in storage so the app opens signed in without a server, and
 * answers sync's requests as an empty, healthy account would, so a fake token is never sent to a
 * real server (whose 401 would sign the page out). Real-account tests use `seedAccount`.
 */
export async function seedSession(page: Page, { withSession = true } = {}) {
  await page.route(`${SUPABASE_URL}/rest/v1/**`, (route) => {
    const request = route.request();
    if (request.url().includes('/rpc/pull_changes'))
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: '{"now":"2026-12-06T10:00:00.000000Z","rows":[]}',
      });
    return route.fulfill({ status: request.method() === 'GET' ? 200 : 201, body: '' });
  });
  const key = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
  await page.addInitScript(
    ({ key, user, withSession }) => {
      localStorage.setItem('gh.identity', JSON.stringify(user));
      if (!withSession) return;
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: 'e2e.access.token',
          refresh_token: 'e2e-refresh',
          token_type: 'bearer',
          expires_in: 3600,
          // Far ahead, so a test that sets the clock to another day never finds the session expired.
          expires_at: Math.floor(Date.now() / 1000) + 10 * 365 * 24 * 3600,
          user: {
            id: user.id,
            email: user.email,
            aud: 'authenticated',
            role: 'authenticated',
            app_metadata: {},
            user_metadata: {},
            created_at: new Date().toISOString(),
          },
        }),
      );
    },
    { key, user: USER, withSession },
  );
}

/** Waits until no toast is animating and none has come or gone for 5 frames, so a fading one doesn't hide the nav from axe. */
export async function toastsSettled(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let quiet = 0;
        let seen = -1;
        const step = () => {
          const toasts = [...document.querySelectorAll('.toast')];
          const busy = toasts.some(
            (t) => t.getAnimations().length > 0 || getComputedStyle(t).opacity !== '1',
          );
          if (!busy && toasts.length === seen) quiet += 1;
          else quiet = 0;
          seen = toasts.length;
          if (quiet >= (toasts.length ? 5 : 2)) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
  );
}

/** Scrolls to the foot of the page and waits until the page stops growing (late rows, notes), so the nav never covers the last row. */
export async function scrollToEnd(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let stable = 0;
        let height = -1;
        let tries = 0;
        const step = () => {
          const el = document.documentElement;
          scrollTo(0, el.scrollHeight);
          const atEnd = scrollY + innerHeight >= el.scrollHeight - 1;
          if (atEnd && el.scrollHeight === height) stable += 1;
          else stable = 0;
          height = el.scrollHeight;
          tries += 1;
          if (stable >= 3 || tries > 300) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
  );
}

/** Scans the toasts on screen once they have settled. */
export async function expectToastAccessible(page: Page) {
  await toastsSettled(page);
  const results = await new AxeBuilder({ page })
    .include('.toast')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
}

/** The page's height once it has been scrolled to the end, and whether it was still there when asked again. */
const footState = (page: Page) =>
  page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    atEnd: scrollY + innerHeight >= document.documentElement.scrollHeight - 1,
  }));

export async function expectNoAxeViolations(page: Page) {
  // The bottom nav covers whatever sits at the foot of the window: scan from the end of the page,
  // where its padding keeps the last row clear, as a person who scrolled down sees it.
  // A section that appears above while the scan runs (Settings' Journal row) pushes the foot under
  // the nav, so a scan counts only if the page was still at its end, at the same height, when it finished.
  let violations: unknown[] = [];
  for (let attempt = 0; attempt < 4; attempt++) {
    await scrollToEnd(page);
    if (await page.locator('.toast').count()) {
      await toastsSettled(page);
      await scrollToEnd(page);
    }
    const before = await footState(page);
    // A toast fading out on its own clock gives axe mid-fade colours: only one that is animating is left out.
    await page.evaluate(() => {
      for (const t of document.querySelectorAll('.toast'))
        if (t.getAnimations().length > 0 || getComputedStyle(t).opacity !== '1')
          t.setAttribute('data-axe-skip', '');
    });
    // A toast that arrives after the check above would be scanned mid-slide: with its animation off it is in its final colours at once.
    await page.evaluate(() => {
      const style = document.createElement('style');
      style.id = 'axe-still';
      style.textContent =
        '.toast { animation: none !important; transition: none !important; opacity: 1 !important; }';
      document.head.append(style);
    });
    const results = await new AxeBuilder({ page })
      .exclude('[data-axe-skip]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
      .analyze();
    await page.evaluate(() => document.getElementById('axe-still')?.remove());
    violations = results.violations;
    const after = await footState(page);
    if (after.atEnd && after.height === before.height) break;
  }
  expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
}

/** At the end of the page the last thing a person can tab to sits above the bottom nav, never under it. */
export async function expectFootClearOfNav(page: Page, label = '') {
  let last = { height: -1, atEnd: false };
  for (let i = 0; i < 20; i++) {
    await scrollToEnd(page);
    await page.waitForTimeout(150);
    const now = await footState(page);
    if (now.atEnd && now.height === last.height) break;
    last = now;
  }
  const foot = await page.evaluate(() => {
    const nav = document.querySelector('.bottom-nav');
    if (!nav) return null;
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
    };
    const focusable = [
      ...document.querySelectorAll(
        'main a[href], main button:not([disabled]), main input:not([disabled]), main select, main textarea, main [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => !nav.contains(el) && visible(el));
    const bottoms = focusable.map((el) => el.getBoundingClientRect().bottom);
    return { lowest: Math.max(...bottoms), navTop: nav.getBoundingClientRect().top };
  });
  expect(foot, `${label}: no bottom nav or focusable element`).not.toBeNull();
  expect(
    foot!.lowest,
    `${label}: the last focusable element ends at ${foot!.lowest}, the nav starts at ${foot!.navTop}`,
  ).toBeLessThanOrEqual(foot!.navTop + 0.5);
}

export async function expectNoHorizontalOverflow(page: Page, label = '') {
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    // One pixel is sub-pixel rounding of a fractional layout width, not overflow.
    if (document.documentElement.scrollWidth <= width + 1) return out;
    for (const el of document.querySelectorAll('body *')) {
      const box = el.getBoundingClientRect();
      const spills =
        el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'visible';
      if (box.width && (box.right > width + 0.5 || spills))
        out.push(`${el.tagName}.${el.className}`);
    }
    return out.length ? out.slice(-4) : ['(sub-pixel)'];
  });
  expect(wide, label).toEqual([]);
}

/** Every row of one local table, read straight from IndexedDB (Dexie database `grithouse-<user id>`). */
export async function readTable<T = Record<string, unknown>>(
  page: Page,
  table: string,
): Promise<T[]> {
  return page.evaluate(
    ({ name, table }) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(table).objectStore(table).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as T[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    { name: `grithouse-${USER.id}`, table },
  );
}

/** Opens the app signed in, with the clock fixed at Sunday 6 December 2026, 10:00 in Accra (UTC). */
export const FIXED_NOW = new Date('2026-12-06T10:00:00Z');

/** Adds rows to a local table straight in IndexedDB (a store with an auto key, like quarantine, gets no id). */
export async function addRows(
  page: Page,
  table: string,
  rows: Record<string, unknown>[],
): Promise<void> {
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
    { name: `grithouse-${USER.id}`, table, rows },
  );
}

/** Merges `patch` into every row of a local table (optionally only rows whose fields equal `where`), straight in IndexedDB. */
export async function patchRows(
  page: Page,
  table: string,
  patch: Record<string, unknown>,
  where: Record<string, unknown> = {},
): Promise<void> {
  await page.evaluate(
    ({ name, table, patch, where }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(table, 'readwrite');
          const store = tx.objectStore(table);
          const all = store.getAll();
          all.onsuccess = () => {
            for (const row of all.result)
              if (Object.entries(where).every(([k, v]) => row[k] === v))
                store.put({ ...row, ...patch });
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: `grithouse-${USER.id}`, table, patch, where },
  );
}

/**
 * Words the browser broke across two lines. A break at a hyphen is ordinary, and a single token
 * wider than the space its text has (its own box: a habit name's column, a title's width) may break
 * (#244; nothing else could be done with it), so neither counts.
 */
export async function splitWords(page: Page, root = 'body'): Promise<string[]> {
  return page.evaluate((sel) => {
    const found: string[] = [];
    const scope = document.querySelector(sel);
    if (!scope) return found;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement;
      if (!parent || parent.closest('script, style, [hidden]')) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      let block: Element = parent;
      while (block.parentElement && /^(inline|contents)/.test(getComputedStyle(block).display))
        block = block.parentElement;
      const bs = getComputedStyle(block);
      const box = block.getBoundingClientRect();
      const pad = parseFloat(bs.paddingLeft) + parseFloat(bs.paddingRight);
      const column = Math.min(box.width - pad, document.documentElement.clientWidth);
      for (const m of (n.textContent ?? '').matchAll(/[^\s\-\u2010-\u2014]+/g)) {
        const r = document.createRange();
        r.setStart(n, m.index!);
        r.setEnd(n, m.index! + m[0].length);
        const rects = [...r.getClientRects()].filter((x) => x.width > 0);
        const lines = new Set(rects.map((x) => Math.round(x.top)));
        if (lines.size < 2) continue;
        const natural = rects.reduce((sum, x) => sum + x.width, 0);
        if (natural > column) continue;
        found.push(m[0]);
      }
    }
    return found;
  }, root);
}

/**
 * Opens Results or Settings from the main navigation: the laptop sidebar lists them, a phone reaches
 * them through More (P2-NavM8).
 */
export async function openLow(page: Page, name: 'Results' | 'Settings' | 'Reminders') {
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  const direct = nav.getByRole('link', { name, exact: true });
  // The sidebar may still be rendering: give a direct link a moment before falling back to More.
  if ((page.viewportSize()?.width ?? 0) >= 1024)
    await direct
      .first()
      .waitFor({ timeout: 3000 })
      .catch(() => undefined);
  if (await direct.count()) return direct.click();
  await nav.getByRole('link', { name: 'More' }).click();
  await page
    .getByRole('link', {
      name:
        name === 'Results'
          ? /Weekly results/
          : name === 'Reminders'
            ? /^Reminders/
            : /Game, data and account/,
    })
    .click();
}

/** The main navigation's labels: five on a phone (Journal, More), ten in the laptop sidebar. */
export const navLabels = (isMobile: boolean) =>
  isMobile
    ? ['Today', 'Goals', 'Tasks', 'Journal', 'More']
    : [
        'Today',
        'Goals',
        'Tasks',
        'Journal',
        'Results',
        'Trends',
        'Quests',
        'Achievements',
        'Reminders',
        'Settings',
      ];

/**
 * Turns Reading and Ideas on for the account (`prefs.module_lists`): there is no switch before the
 * Appearance page (M14), so the settings row is written straight into IndexedDB. Open the app first
 * (any page) so the database exists, and load the page you want afterwards.
 */
export async function turnListsOn(page: Page, userId = USER.id): Promise<void> {
  await page.evaluate(
    (name) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('user_settings', 'readwrite');
          const store = tx.objectStore('user_settings');
          const id = name.replace('grithouse-', '');
          const got = store.get(id);
          got.onsuccess = () => {
            const stamp = `${Date.now().toString(16).padStart(12, '0')}-0000-${id}`;
            const row = got.result ?? {
              id,
              user_id: id,
              created_hlc: '000000000000-0000-' + id,
              updated_hlc: '000000000000-0000-' + id,
              device_id: id,
              deleted_at: null,
              field_hlc: {},
              timezone: 'UTC',
              week_start: 1,
              game_intensity: 'subtle',
              xp_experiment_group: null,
              hub_name: null,
              celebrations: true,
              haptics: true,
              sunday_nudge: false,
              sunday_nudge_time: '19:00',
              journal_key: null,
              prefs: {},
            };
            row.prefs = { ...row.prefs, module_lists: true };
            row.field_hlc = { ...row.field_hlc, 'prefs.module_lists': stamp };
            store.put(row);
          };
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    `grithouse-${userId}`,
  );
}
