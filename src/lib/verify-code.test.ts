import { describe, expect, it } from 'vitest';
import { classifyVerifyError, codeDigits, normaliseCode, CODE_LIFETIME_MS } from './verify-code';

describe('code entry', () => {
  it('keeps the digits as they arrive, at most six', () => {
    expect(codeDigits('482 913')).toBe('482913');
    expect(codeDigits('482-913')).toBe('482913');
    expect(codeDigits('48291399')).toBe('482913');
    expect(codeDigits('48a')).toBe('48');
  });

  it('accepts exactly six digits', () => {
    expect(normaliseCode(' 123 456 ')).toBe('123456');
    expect(normaliseCode('12345')).toBeNull();
    expect(normaliseCode('')).toBeNull();
  });

  it('classifies verifyOtp errors', () => {
    const rejected = { status: 403, code: 'otp_expired' };
    expect(classifyVerifyError({ name: 'AuthRetryableFetchError' }, false)).toBe('offline');
    expect(classifyVerifyError({ status: 429, code: 'over_request_rate_limit' }, true)).toBe(
      'rate',
    );
    expect(classifyVerifyError(rejected, true)).toBe('wrong');
    expect(classifyVerifyError(rejected, true, 1_000, 1_000 + CODE_LIFETIME_MS - 1)).toBe('wrong');
    expect(classifyVerifyError(rejected, true, 1_000, 1_000 + CODE_LIFETIME_MS)).toBe('expired');
    expect(classifyVerifyError({ status: 500 }, true)).toBe('failed');
  });
});
