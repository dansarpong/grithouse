import { describe, expect, it } from 'vitest';
import { classifyOtpError, formatWait, isValidEmail } from './send-link';
import { deviceLabel, isPhone } from './device-label';

describe('email validation', () => {
  it('wants a full address', () => {
    expect(isValidEmail('name@example.com')).toBe(true);
    expect(isValidEmail(' name@example.com ')).toBe(true);
    expect(isValidEmail('you@example')).toBe(false);
    expect(isValidEmail('you@')).toBe(false);
    expect(isValidEmail('you example@x.com')).toBe(false);
    expect(isValidEmail('')).toBe(false);
  });

  it('follows GoTrue: no leading, trailing or doubled dots, length limits', () => {
    for (const bad of [
      '.me@example.com',
      'me.@example.com',
      'me..you@example.com',
      'me@example..com',
      'me@.example.com',
      'me@example.com.',
      'a@b@example.com',
      'me you@example.com',
      'me@-example.com',
      'me@example.123',
      `${'a'.repeat(65)}@example.com`,
      `me@${'a'.repeat(250)}.com`,
    ]) {
      expect(isValidEmail(bad), bad).toBe(false);
    }
    for (const good of [
      'first.last+tag@example.co.uk',
      `${'a'.repeat(64)}@example.com`,
      "o'brien@example.org",
      'me@bücher.de',
      'mé@example.com',
      'jürgen.müller@example.de',
    ]) {
      expect(isValidEmail(good), good).toBe(true);
    }
  });
});

describe('send failures', () => {
  it('reports offline whatever the error was', () => {
    expect(classifyOtpError({ name: 'AuthRetryableFetchError' }, false).kind).toBe('offline');
  });
  it('reads the wait from a rate limit error', () => {
    expect(
      classifyOtpError(
        {
          status: 429,
          message: 'For security purposes, you can only request this after 45 seconds.',
        },
        true,
      ),
    ).toEqual({ kind: 'rate', waitSeconds: 45 });
    expect(classifyOtpError({ code: 'over_email_send_rate_limit' }, true)).toEqual({
      kind: 'rate',
      waitSeconds: 60,
    });
  });
  it('treats anything else as a failed send', () => {
    expect(classifyOtpError({ status: 500 }, true).kind).toBe('failed');
    expect(classifyOtpError({ name: 'AuthRetryableFetchError', status: 0 }, true).kind).toBe(
      'failed',
    );
  });
  it('formats the countdown', () => {
    expect(formatWait(45)).toBe('0:45');
    expect(formatWait(60)).toBe('1:00');
    expect(formatWait(5)).toBe('0:05');
  });
});

describe('device label', () => {
  it('names the device kind and browser', () => {
    const pixel =
      'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit Chrome/120 Mobile Safari/537';
    expect(deviceLabel(pixel, isPhone({ userAgent: pixel }))).toBe('Phone · Chrome');
    expect(deviceLabel('Mozilla/5.0 (Macintosh) AppleWebKit Version/17 Safari/605', false)).toBe(
      'Laptop · Safari',
    );
    expect(deviceLabel('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537 Edg/120', false)).toBe(
      'Laptop · Edge',
    );
    expect(deviceLabel('Mozilla/5.0 (X11; Linux) Gecko/20100101 Firefox/120', false)).toBe(
      'Laptop · Firefox',
    );
  });

  it('tells a phone from a tablet or computer, preferring the browser flag', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148';
    const ipad = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) Mobile/15E148 Safari/604';
    const androidTablet = 'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit Chrome/120 Safari';
    expect(isPhone({ userAgent: iphone })).toBe(true);
    expect(isPhone({ userAgent: androidTablet })).toBe(false);
    expect(isPhone({ userAgent: 'Mozilla/5.0 (Macintosh) Safari/605' })).toBe(false);
    expect(isPhone({ userAgent: iphone, userAgentData: { mobile: false } })).toBe(false);
    expect(isPhone({ userAgent: 'Desktop', userAgentData: { mobile: true } })).toBe(true);
    expect(isPhone({ userAgent: ipad })).toBe(false);
  });
});
