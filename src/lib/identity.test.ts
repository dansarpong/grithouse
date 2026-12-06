import { describe, expect, it } from 'vitest';
import { clearIdentity, readIdentity, writeIdentity } from './identity';

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe('cached identity', () => {
  it('round trips and clears', () => {
    const s = memory();
    expect(readIdentity(s)).toBeNull();
    writeIdentity({ id: 'u1', email: 'me@example.test' }, s);
    expect(readIdentity(s)).toEqual({ id: 'u1', email: 'me@example.test' });
    clearIdentity(s);
    expect(readIdentity(s)).toBeNull();
  });

  it('ignores corrupt or incomplete values', () => {
    const s = memory();
    s.setItem('gh.identity', '{nope');
    expect(readIdentity(s)).toBeNull();
    s.setItem('gh.identity', JSON.stringify({ id: 1 }));
    expect(readIdentity(s)).toBeNull();
  });
});
