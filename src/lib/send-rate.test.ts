import { describe, expect, it } from 'vitest';
import { recordSend, secondsUntilNextSend } from './send-rate';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe('per-address send limit', () => {
  it('allows the first send and blocks the same address for 60 seconds', () => {
    const store = memory();
    expect(secondsUntilNextSend('a@example.test', 1_000, store)).toBe(0);
    recordSend('a@example.test', 1_000, store);
    expect(secondsUntilNextSend('a@example.test', 1_000, store)).toBe(60);
    expect(secondsUntilNextSend('a@example.test', 31_000, store)).toBe(30);
    expect(secondsUntilNextSend('a@example.test', 60_999, store)).toBe(1);
    expect(secondsUntilNextSend('a@example.test', 61_000, store)).toBe(0);
  });

  it('ignores case and spaces, and keeps addresses apart', () => {
    const store = memory();
    recordSend(' A@Example.test ', 0, store);
    expect(secondsUntilNextSend('a@example.test', 1_000, store)).toBe(59);
    expect(secondsUntilNextSend('b@example.test', 1_000, store)).toBe(0);
  });

  it('survives damaged storage', () => {
    const store = memory();
    store.setItem('gh.link-sent', '{not json');
    expect(secondsUntilNextSend('a@example.test', 0, store)).toBe(0);
  });
});
