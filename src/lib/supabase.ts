import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseUrl = url;

/** The query the page opened with: the client strips `?code=` as soon as it has tried to exchange it. */
export const landedSearch = typeof location === 'undefined' ? '' : location.search;

export const supabase = createClient(url || 'http://127.0.0.1:54321', key || 'missing-key', {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
