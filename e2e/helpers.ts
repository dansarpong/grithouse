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
          expires_at: Math.floor(Date.now() / 1000) + 3600,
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

export async function expectNoAxeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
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
