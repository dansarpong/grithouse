import { describe, expect, it } from 'vitest';
import { whileIdle } from './once';

describe('whileIdle', () => {
  it('ignores a second call while the first runs and allows another after', async () => {
    let runs = 0;
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const act = whileIdle(async () => {
      runs += 1;
      await gate;
    });
    const first = act();
    await act();
    expect(runs).toBe(1);
    release();
    await first;
    await act();
    expect(runs).toBe(2);
  });

  it('allows another call after a failure', async () => {
    let runs = 0;
    const act = whileIdle(async () => {
      runs += 1;
      throw new Error('no');
    });
    await act().catch(() => undefined);
    await act().catch(() => undefined);
    expect(runs).toBe(2);
  });
});
