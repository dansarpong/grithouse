import { expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { SERVICE_KEY, SUPABASE_URL } from './mail-helpers';

const ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

export interface Account {
  id: string;
  email: string;
  password: string;
}

interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  expires_in: number;
  token_type: string;
  user: { id: string; email: string };
}

/** Sign-ups are off, so accounts come from the admin API, with a password so tests can sign in directly. */
export async function createAccount(request: APIRequestContext, label: string): Promise<Account> {
  const email = `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const password = `pw-${Math.random().toString(36).slice(2)}-${Date.now()}`;
  const res = await request.post(`${SUPABASE_URL}/auth/v1/admin/users`, {
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
    data: { email, password, email_confirm: true },
  });
  expect(res.ok()).toBe(true);
  const user = (await res.json()) as { id: string };
  return { id: user.id, email, password };
}

/** A new session for the account: every "device" signs in on its own, so refresh tokens never collide. */
export async function signInSession(request: APIRequestContext, a: Account): Promise<Session> {
  const res = await request.post(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    headers: { apikey: ANON_KEY },
    data: { email: a.email, password: a.password },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as Session;
}

/** Opens every page of the context already signed in as the account. */
export async function seedAccount(context: BrowserContext, request: APIRequestContext, a: Account) {
  const session = await signInSession(request, a);
  await context.addInitScript(
    ({ key, session, identity }) => {
      // Only the first page load of a context seeds; later loads keep whatever the app stored.
      if (localStorage.getItem('gh.e2e-seeded') === identity.id) return;
      localStorage.setItem('gh.e2e-seeded', identity.id);
      localStorage.setItem('gh.identity', JSON.stringify(identity));
      localStorage.setItem(key, JSON.stringify(session));
    },
    { key: STORAGE_KEY, session, identity: { id: a.id, email: a.email } },
  );
  return session;
}

/** Signs a page in as another account without going through email (a fresh session in storage). */
export async function switchTo(page: Page, request: APIRequestContext, a: Account) {
  const session = await signInSession(request, a);
  await page.evaluate(
    ({ key, session, identity }) => {
      localStorage.setItem('gh.identity', JSON.stringify(identity));
      localStorage.setItem(key, JSON.stringify(session));
    },
    { key: STORAGE_KEY, session, identity: { id: a.id, email: a.email } },
  );
  await page.reload();
}

/** Rows of a table as the account sees them on the server. */
export async function serverRows<T = Record<string, unknown>>(
  request: APIRequestContext,
  a: Account,
  table: string,
): Promise<T[]> {
  const session = await signInSession(request, a);
  const res = await request.get(`${SUPABASE_URL}/rest/v1/${table}?select=*`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${session.access_token}` },
  });
  expect(res.ok()).toBe(true);
  return (await res.json()) as T[];
}

/** Every row of one local table of the account's database. */
export async function localRows<T = Record<string, unknown>>(
  page: Page,
  a: Account,
  table: string,
): Promise<T[]> {
  return page.evaluate(
    ({ name, table }) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains(table)) {
            db.close();
            resolve([]);
            return;
          }
          const req = db.transaction(table).objectStore(table).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as T[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    { name: `grithouse-${a.id}`, table },
  );
}

/** Writes rows straight into a local table (and optionally the outbox), as a buggy build might. */
export async function putLocal(
  page: Page,
  a: Account,
  table: string,
  row: Record<string, unknown>,
  outbox?: Record<string, unknown>,
) {
  await page.evaluate(
    ({ name, table, row, outbox }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(name);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(outbox ? [table, 'outbox'] : [table], 'readwrite');
          tx.objectStore(table).put(row);
          if (outbox) tx.objectStore('outbox').add(outbox);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: `grithouse-${a.id}`, table, row, outbox },
  );
}
