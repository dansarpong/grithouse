import { describe, expect, it } from 'vitest';
import { iphoneNote, lastSeenText, type Env } from './reminder-text';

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
