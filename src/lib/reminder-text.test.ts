import { describe, expect, it } from 'vitest';
import { allowStep, iphoneNote, lastSeenText, type Env } from './reminder-text';

const env = (over: Partial<Env>): Env => ({
  ios: true,
  standalone: false,
  iosVersion: [17, 2],
  push: false,
  ...over,
});

describe('iphoneNote', () => {
  it('is never shown off iOS', () => {
    expect(iphoneNote(env({ ios: false }))).toBeNull();
  });
  it('asks for the Home Screen outside the installed app', () => {
    expect(iphoneNote(env({}))).toBe('home');
    expect(iphoneNote(env({ iosVersion: null }))).toBe('home');
  });
  it('goes once installed', () => {
    expect(iphoneNote(env({ standalone: true, push: true }))).toBeNull();
  });
  it('says too old before 16.4, installed or not', () => {
    expect(iphoneNote(env({ iosVersion: [16, 3] }))).toBe('old');
    expect(iphoneNote(env({ iosVersion: [15, 8], standalone: true }))).toBe('old');
    expect(iphoneNote(env({ iosVersion: [16, 4] }))).toBe('home');
  });
});

describe('lastSeenText', () => {
  it('counts days', () => {
    expect(lastSeenText('2026-12-09', '2026-12-09')).toBe('Last seen today');
    expect(lastSeenText('2026-12-08', '2026-12-09')).toBe('Last seen yesterday');
    expect(lastSeenText('2026-12-07', '2026-12-09')).toBe('Last seen 2 days ago');
    expect(lastSeenText(null, '2026-12-09')).toBe('');
  });
});

describe('allowStep', () => {
  const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36';
  const brave = `${chrome} Brave/120`;
  const opera = `${chrome} OPR/105.0`;
  const samsung =
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 SamsungBrowser/23.0 Chrome/115.0 Mobile Safari/537.36';
  const safari =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.2 Safari/605.1.15';
  const firefox = 'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0';
  const hidden = 'Mozilla/5.0 (compatible)';
  it('gives Chrome-based browsers the Chrome steps and Safari on a Mac its own', () => {
    for (const ua of [chrome, brave, opera, samsung])
      expect(allowStep(ua, false)).toMatch(/Site settings/);
    expect(allowStep(safari, false)).toMatch(/^Safari › Settings/);
    expect(allowStep(firefox, false)).toMatch(/clear the block/);
    expect(allowStep(safari, true)).toMatch(/^Open Settings ›/);
  });
  it('gives any other browser the generic line, never naming one', () => {
    expect(allowStep(hidden, false)).toBe(
      'Open this site’s settings in your browser, often from the icon left of the address, and allow notifications.',
    );
  });
});
