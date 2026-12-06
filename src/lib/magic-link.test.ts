import { describe, expect, it } from 'vitest';
import { authErrorCode, checkPastedLink } from './magic-link';

const allowed = ['https://grithouse.dansarpong.com', 'https://abc.supabase.co'];

describe('pasted sign-in link', () => {
  it('follows links to this site or the auth server', () => {
    expect(
      checkPastedLink(' https://abc.supabase.co/auth/v1/verify?token=x&type=magiclink ', allowed),
    ).toEqual({
      kind: 'follow',
      url: 'https://abc.supabase.co/auth/v1/verify?token=x&type=magiclink',
    });
    expect(checkPastedLink('https://grithouse.dansarpong.com/#access_token=a', allowed).kind).toBe(
      'follow',
    );
  });

  it('rejects other origins, schemes and junk', () => {
    expect(checkPastedLink('https://evil.example/auth/v1/verify', allowed).kind).toBe('invalid');
    expect(checkPastedLink('javascript:alert(1)', allowed).kind).toBe('invalid');
    expect(checkPastedLink('https://abc.supabase.co.evil.example/', allowed).kind).toBe('invalid');
    expect(checkPastedLink('not a url', allowed).kind).toBe('invalid');
    expect(checkPastedLink('', allowed).kind).toBe('invalid');
  });
});

describe('auth error in the URL hash', () => {
  it('reads the error code', () => {
    expect(authErrorCode('#error=access_denied&error_code=otp_expired&error_description=x')).toBe(
      'otp_expired',
    );
    expect(authErrorCode('#error=access_denied')).toBe('access_denied');
    expect(authErrorCode('#access_token=abc')).toBeNull();
    expect(authErrorCode('')).toBeNull();
  });
});
