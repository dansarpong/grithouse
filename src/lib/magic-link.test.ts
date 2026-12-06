import { describe, expect, it } from 'vitest';
import { authErrorCode, hasLinkCode } from './magic-link';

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

describe('PKCE link', () => {
  it('spots a code in the query', () => {
    expect(hasLinkCode('?code=abc-123')).toBe(true);
    expect(hasLinkCode('?error=access_denied')).toBe(false);
    expect(hasLinkCode('')).toBe(false);
  });
});
