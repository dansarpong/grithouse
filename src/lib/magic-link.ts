export type LinkCheck = { kind: 'follow'; url: string } | { kind: 'invalid' };

/**
 * A pasted sign-in link is only followed when it points at this site or the
 * Supabase auth server; anything else is rejected so the field can't send the
 * browser to an arbitrary address.
 */
export function checkPastedLink(raw: string, allowedOrigins: string[]): LinkCheck {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { kind: 'invalid' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { kind: 'invalid' };
  if (!allowedOrigins.includes(url.origin)) return { kind: 'invalid' };
  return { kind: 'follow', url: url.toString() };
}

/**
 * Reads the error Supabase puts in the URL hash (or, with PKCE, the query) after a
 * failed link, e.g. `otp_expired`. Pass `location.hash` or `location.search`.
 */
export function authErrorCode(hash: string): string | null {
  const params = new URLSearchParams(hash.replace(/^[#?]/, ''));
  return params.get('error_code') ?? params.get('error');
}
