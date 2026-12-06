/**
 * Reads the error Supabase puts in the URL hash (or, with PKCE, the query) after a
 * failed link, e.g. `otp_expired`. Pass `location.hash` or `location.search`.
 */
export function authErrorCode(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^[#?]/, ''));
  return params.get('error_code') ?? params.get('error');
}

/** A PKCE link lands with `?code=`. Only the browser that asked for the link can exchange it. */
export function hasLinkCode(search: string): boolean {
  return new URLSearchParams(search.replace(/^[#?]/, '')).has('code');
}

/** Set as `linkError` when a link was opened in a browser that didn't ask for it. */
export const OTHER_BROWSER = 'other_browser';
