import { GoTrueClient, type SupportedStorage } from '@supabase/auth-js';
import { PostgrestClient } from '@supabase/postgrest-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseUrl = url;

/** The query the page opened with: the client strips `?code=` as soon as it has tried to exchange it. */
export const landedSearch = typeof location === 'undefined' ? '' : location.search;

const base = url || 'http://127.0.0.1:54321';
const anon: string = key || 'missing-key';

/** Only what the app uses: sign-in (GoTrue) and queries (PostgREST). */
export interface AppClient {
  auth: GoTrueClient;
  rpc: PostgrestClient['rpc'];
  from: PostgrestClient['from'];
}

interface ClientOptions {
  fetch?: typeof fetch;
  storage?: SupportedStorage;
  autoRefreshToken?: boolean;
}

export function createAppClient(
  origin: string,
  anonKey: string,
  { fetch: doFetch = (...a) => fetch(...a), storage, autoRefreshToken = true }: ClientOptions = {},
): AppClient {
  const auth = new GoTrueClient({
    url: new URL('auth/v1', origin).href,
    headers: { Authorization: `Bearer ${anonKey}`, apikey: anonKey },
    // The name supabase-js gives it, so a session stored by an earlier build is still found.
    storageKey: `sb-${new URL(origin).hostname.split('.')[0]}-auth-token`,
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken,
    detectSessionInUrl: true,
    fetch: doFetch,
    ...(storage ? { storage } : {}),
  });
  const rest = new PostgrestClient(new URL('rest/v1', origin).href, {
    fetch: doFetch,
    // The account's token when there is a session, else the anon key, as supabase-js does.
    wrapFetch: (f) => async (input, init) => {
      const token = (await auth.getSession()).data.session?.access_token;
      const headers = new Headers(init?.headers);
      if (!headers.has('apikey')) headers.set('apikey', anonKey);
      if (!headers.has('Authorization')) {
        const bearer = token ?? (/^sb_(publishable|secret)_/.test(anonKey) ? null : anonKey);
        if (bearer) headers.set('Authorization', `Bearer ${bearer}`);
      }
      return f(input, { ...init, headers });
    },
  });
  // supabase-js would also build the realtime, storage and functions clients, about 28 KB
  // compressed nobody calls.
  return { auth, rpc: rest.rpc.bind(rest), from: rest.from.bind(rest) };
}

export const supabase = createAppClient(base, anon);
