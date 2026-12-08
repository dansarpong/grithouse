import { describe, expect, it } from 'vitest';
import authPkg from '@supabase/auth-js/package.json?raw';
import postgrestPkg from '@supabase/postgrest-js/package.json?raw';
import supabasePkg from '@supabase/supabase-js/package.json?raw';
import rootPkg from '../../package.json?raw';
import { createAppClient } from './supabase';

const BASE = 'https://abcdefghijklmnopqrst.supabase.co';
const ANON = 'test-anon-placeholder';

function harness(session: string | null) {
  const seen: { url: string; headers: Headers }[] = [];
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const doFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    seen.push({ url: String(input), headers: new Headers(init?.headers) });
    return new Response('{"rows":[],"now":null}', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  if (session) {
    const now = Math.floor(Date.now() / 1000);
    store.set(
      'sb-abcdefghijklmnopqrst-auth-token',
      JSON.stringify({
        access_token: session,
        refresh_token: 'rt',
        expires_in: 3600,
        expires_at: now + 3600,
        token_type: 'bearer',
        user: { id: 'u1', email: 'a@example.test' },
      }),
    );
  }
  const client = createAppClient(BASE, ANON, { fetch: doFetch, storage, autoRefreshToken: false });
  return { client, seen };
}

const b64url = (o: object) =>
  btoa(JSON.stringify(o)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
const jwt = () =>
  ['e30', b64url({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 }), 'sig'].join('.');

describe('the app client sends the right headers', () => {
  it('signed in: the session token as Bearer, and the apikey, on rpc and table calls', async () => {
    const token = jwt();
    const { client, seen } = harness(token);
    await client.rpc('pull_changes', { max_rows: 1 });
    await client.from('habit').upsert([{ id: 'x' }], { onConflict: 'id' });
    expect(seen).toHaveLength(2);
    for (const s of seen) {
      expect(s.headers.get('authorization')).toBe(`Bearer ${token}`);
      expect(s.headers.get('apikey')).toBe(ANON);
    }
  });

  it('signed out: the anon key as both, never an empty Bearer', async () => {
    const { client, seen } = harness(null);
    await client.rpc('pull_changes', { max_rows: 1 });
    expect(seen[0]!.headers.get('apikey')).toBe(ANON);
    expect(seen[0]!.headers.get('authorization')).toBe(`Bearer ${ANON}`);
  });

  it('a publishable key is sent as apikey only, with no Bearer fallback signed out', async () => {
    const key = 'sb_publishable_test-placeholder';
    const seen: Headers[] = [];
    const doFetch = (async (_: RequestInfo | URL, init?: RequestInit) => {
      seen.push(new Headers(init?.headers));
      return new Response('{"rows":[],"now":null}', {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    const client = createAppClient(BASE, key, { fetch: doFetch, storage, autoRefreshToken: false });
    await client.rpc('pull_changes', { max_rows: 1 });
    expect(seen[0]!.get('apikey')).toBe(key);
    expect(seen[0]!.get('authorization')).toBeNull();
  });
});

describe('the Supabase packages', () => {
  it('are pinned to one version', () => {
    const pkg = JSON.parse(rootPkg);
    const pinned = [
      pkg.dependencies['@supabase/auth-js'],
      pkg.dependencies['@supabase/postgrest-js'],
      pkg.devDependencies['@supabase/supabase-js'],
    ];
    expect(new Set(pinned).size).toBe(1);
    expect(pinned[0]).toMatch(/^\d+\.\d+\.\d+$/);
    const installed = [authPkg, postgrestPkg, supabasePkg].map((p) => JSON.parse(p).version);
    expect(installed).toEqual([pinned[0], pinned[0], pinned[0]]);
  });
});
