import { GoTrueClient } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import type { SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseUrl = url;

/** The query the page opened with: the client strips `?code=` as soon as it has tried to exchange it. */
export const landedSearch = typeof location === 'undefined' ? '' : location.search;

const base = url || 'http://127.0.0.1:54321';
const anon: string = key || 'missing-key';

const auth = new GoTrueClient({
  url: new URL('auth/v1', base).href,
  headers: { Authorization: `Bearer ${anon}`, apikey: anon },
  // The name supabase-js gives it, so a session stored by an earlier build is still found.
  storageKey: `sb-${new URL(base).hostname.split('.')[0]}-auth-token`,
  flowType: 'pkce',
  persistSession: true,
  autoRefreshToken: true,
  detectSessionInUrl: true,
});

const rest = new PostgrestClient(new URL('rest/v1', base).href, {
  fetch: (...a) => fetch(...a),
  // The account's token when there is a session, else the anon key, as supabase-js does.
  wrapFetch: (f) => async (input, init) => {
    const token = (await auth.getSession()).data.session?.access_token;
    const headers = new Headers(init?.headers);
    if (!headers.has('apikey')) headers.set('apikey', anon);
    if (!headers.has('Authorization')) {
      const bearer = token ?? (/^sb_(publishable|secret)_/.test(anon) ? null : anon);
      if (bearer) headers.set('Authorization', `Bearer ${bearer}`);
    }
    return f(input, { ...init, headers });
  },
});

/**
 * Only what the app uses: sign-in (GoTrue) and queries (PostgREST). supabase-js itself also
 * builds the realtime, storage and functions clients, about 28 KB compressed nobody calls.
 */
export const supabase = {
  auth,
  rpc: rest.rpc.bind(rest),
  from: rest.from.bind(rest),
} as unknown as SupabaseClient;
