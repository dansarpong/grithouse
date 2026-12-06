import { describe, expect, it } from 'vitest';
import {
  compareHlc,
  formatHlc,
  HlcDriftError,
  HybridLogicalClock,
  isHlc,
  MAX_DRIFT_MS,
  MAX_LOCAL_AHEAD_MS,
  maxHlc,
  parseHlc,
} from './hlc';

const A = '0190aaaa-0000-7000-8000-000000000001';
const B = '0190bbbb-0000-7000-8000-000000000002';

function clock(node: string, start: number) {
  const wall = { t: start };
  return { wall, hlc: new HybridLogicalClock(node, () => wall.t) };
}

describe('HLC format', () => {
  it('round trips', () => {
    const s = formatHlc({ physical: 1_765_000_000_000, counter: 42, node: A });
    expect(isHlc(s)).toBe(true);
    expect(parseHlc(s)).toEqual({ physical: 1_765_000_000_000, counter: 42, node: A });
  });

  it('sorts as a string exactly as it does numerically', () => {
    const stamps = [
      formatHlc({ physical: 9, counter: 1, node: A }),
      formatHlc({ physical: 10, counter: 0, node: A }),
      formatHlc({ physical: 10, counter: 0xff, node: A }),
      formatHlc({ physical: 10, counter: 0x100, node: A }),
      formatHlc({ physical: 0xabcdef, counter: 0, node: A }),
    ];
    expect([...stamps].sort()).toEqual(stamps);
    expect(compareHlc(stamps[0]!, stamps[1]!)).toBe(-1);
    expect(compareHlc(stamps[1]!, stamps[0]!)).toBe(1);
    expect(compareHlc(stamps[1]!, stamps[1]!)).toBe(0);
    expect(maxHlc(stamps[0]!, stamps[4]!)).toBe(stamps[4]);
  });

  it('breaks ties on the node id', () => {
    const a = formatHlc({ physical: 5, counter: 0, node: A });
    const b = formatHlc({ physical: 5, counter: 0, node: B });
    expect(compareHlc(a, b)).toBe(-1);
  });

  it('rejects malformed stamps and out of range parts', () => {
    expect(() => parseHlc('nonsense')).toThrow();
    expect(isHlc('1-2-3')).toBe(false);
    expect(() => formatHlc({ physical: -1, counter: 0, node: A })).toThrow(RangeError);
    expect(() => formatHlc({ physical: 1, counter: 0x10000, node: A })).toThrow(RangeError);
  });
});

describe('HLC local events', () => {
  it('increases with the wall clock', () => {
    const { wall, hlc } = clock(A, 1000);
    const s1 = hlc.now();
    wall.t = 2000;
    const s2 = hlc.now();
    expect(parseHlc(s2).physical).toBe(2000);
    expect(parseHlc(s2).counter).toBe(0);
    expect(s2 > s1).toBe(true);
  });

  it('bumps the counter when the wall clock has not moved', () => {
    const { hlc } = clock(A, 1000);
    const stamps = [hlc.now(), hlc.now(), hlc.now()];
    expect(stamps.map((s) => parseHlc(s).counter)).toEqual([0, 1, 2]);
    expect([...stamps].sort()).toEqual(stamps);
  });

  it('never goes backwards when the phone clock is set back', () => {
    const { wall, hlc } = clock(A, 5_000_000);
    const before = hlc.now();
    wall.t = 1_000;
    const after = hlc.now();
    expect(after > before).toBe(true);
    expect(parseHlc(after).physical).toBe(5_000_000);
  });

  it('rolls into the next millisecond when the counter overflows', () => {
    const h = new HybridLogicalClock(A, () => 100, { physical: 100, counter: 0xfffe });
    const s1 = h.now();
    const s2 = h.now();
    expect(parseHlc(s1)).toMatchObject({ physical: 100, counter: 0xffff });
    expect(parseHlc(s2)).toMatchObject({ physical: 101, counter: 0 });
    expect(s2 > s1).toBe(true);
  });

  it('resumes from persisted state after a restart with a lower clock', () => {
    const { hlc } = clock(A, 1000);
    hlc.now();
    const last = hlc.now();
    const restarted = new HybridLogicalClock(A, () => 10, hlc.state);
    expect(restarted.now() > last).toBe(true);
  });
});

describe('HLC clock skew between devices', () => {
  it('receive moves past a remote stamp from a clock running ahead', () => {
    const phone = clock(A, 1_000);
    const laptop = clock(B, 9_000_000);
    const fromLaptop = laptop.hlc.now();
    const received = phone.hlc.receive(fromLaptop);
    expect(received > fromLaptop).toBe(true);
    expect(phone.hlc.now() > fromLaptop).toBe(true);
  });

  it('an edit made after seeing a remote edit sorts after it, even with a slow clock', () => {
    const slow = clock(A, 1_000);
    const fast = clock(B, 8_000_000);
    const remoteEdit = fast.hlc.now();
    slow.hlc.receive(remoteEdit);
    const laterEdit = slow.hlc.now();
    expect(compareHlc(laterEdit, remoteEdit)).toBe(1);
  });

  it('a wrong clock behind real time cannot reorder causally ordered edits', () => {
    const a = clock(A, 10_000);
    const b = clock(B, 10);
    const e1 = a.hlc.now();
    b.hlc.receive(e1);
    const e2 = b.hlc.now();
    a.hlc.receive(e2);
    const e3 = a.hlc.now();
    expect(e1 < e2 && e2 < e3).toBe(true);
  });

  it('concurrent edits with equal physical time are ordered deterministically by node', () => {
    const a = clock(A, 5_000);
    const b = clock(B, 5_000);
    const ea = a.hlc.now();
    const eb = b.hlc.now();
    expect(compareHlc(ea, eb)).toBe(-1);
    expect(compareHlc(eb, ea)).toBe(1);
  });

  it('receive with the same physical time merges counters', () => {
    const a = clock(A, 5_000);
    const b = clock(B, 5_000);
    a.hlc.now();
    a.hlc.now();
    const remote = a.hlc.now();
    b.hlc.now();
    const merged = b.hlc.receive(remote);
    expect(parseHlc(merged).counter).toBeGreaterThan(parseHlc(remote).counter);
    expect(merged > remote).toBe(true);
  });

  it('receive of an old stamp still advances local time', () => {
    const a = clock(A, 9_000);
    const old = formatHlc({ physical: 10, counter: 3, node: B });
    const before = a.hlc.now();
    const after = a.hlc.receive(old);
    expect(after > before).toBe(true);
  });

  it('receive uses the wall clock when it is ahead of everything', () => {
    const a = clock(A, 100);
    a.hlc.now();
    a.wall.t = 500;
    const s = a.hlc.receive(formatHlc({ physical: 50, counter: 9, node: B }));
    expect(parseHlc(s)).toMatchObject({ physical: 500, counter: 0 });
  });

  it('receive rolls over on counter overflow', () => {
    const a = clock(A, 100);
    const remote = formatHlc({ physical: 100, counter: 0xffff, node: B });
    a.hlc.now();
    const s = a.hlc.receive(remote);
    expect(parseHlc(s)).toMatchObject({ physical: 101, counter: 0 });
  });

  it('keeps a total order across a three-way exchange with skewed clocks', () => {
    const devices = [clock(A, 1_000), clock(B, 500_000), clock('0190cccc', 20)];
    const log: string[] = [];
    for (let round = 0; round < 30; round++) {
      const d = devices[round % 3]!;
      const peer = devices[(round + 1) % 3]!;
      if (log.length) d.hlc.receive(log.at(-1)!);
      d.wall.t += round % 2;
      log.push(d.hlc.now());
      peer.wall.t -= 3;
    }
    expect([...log].sort()).toEqual(log);
    expect(new Set(log).size).toBe(log.length);
  });

  it('rejects a received stamp too far ahead of the wall clock and leaves the clock alone', () => {
    const a = clock(A, 1_000);
    const before = a.hlc.now();
    const state = a.hlc.state;
    const bad = formatHlc({ physical: 1_000 + MAX_DRIFT_MS + 1, counter: 0, node: B });
    expect(() => a.hlc.receive(bad)).toThrow(HlcDriftError);
    expect(a.hlc.state).toEqual(state);
    expect(a.hlc.now() > before).toBe(true);
    const ok = formatHlc({ physical: 1_000 + MAX_DRIFT_MS, counter: 0, node: B });
    expect(() => a.hlc.receive(ok)).not.toThrow();
  });

  it('adopt takes stored state only when it is ahead', () => {
    const a = clock(A, 1_000);
    a.hlc.now();
    a.hlc.adopt({ physical: 5_000, counter: 7 });
    expect(a.hlc.state).toEqual({ physical: 5_000, counter: 7 });
    a.hlc.adopt({ physical: 4_000, counter: 99 });
    expect(a.hlc.state).toEqual({ physical: 5_000, counter: 7 });
    expect(parseHlc(a.hlc.now())).toMatchObject({ physical: 5_000, counter: 8 });
  });

  it('clamps stored state beyond wall plus the local limit, on load and on adopt', () => {
    const wall = 1_000;
    const limit = wall + MAX_LOCAL_AHEAD_MS;
    const loaded = new HybridLogicalClock(A, () => wall, { physical: limit + 5_000, counter: 9 });
    expect(loaded.state).toEqual({ physical: limit, counter: 0 });
    const a = clock(A, wall);
    a.hlc.adopt({ physical: limit + 1, counter: 3 });
    expect(a.hlc.state).toEqual({ physical: limit, counter: 0 });
    a.hlc.adopt({ physical: limit - 1, counter: 3 });
    expect(a.hlc.state.physical).toBe(limit);
  });

  it('tolerates at least the 1 day the server allows when receiving, but keeps local state under it', () => {
    expect(MAX_DRIFT_MS).toBeGreaterThanOrEqual(24 * 60 * 60 * 1000);
    expect(MAX_LOCAL_AHEAD_MS).toBeLessThan(24 * 60 * 60 * 1000);
  });

  it('still accepts a received stamp up to the 3 day tolerance, past the local clamp', () => {
    const { wall, hlc } = clock(A, 1_000);
    const ahead = formatHlc({ physical: wall.t + MAX_LOCAL_AHEAD_MS + 1, counter: 0, node: B });
    expect(() => hlc.receive(ahead)).not.toThrow();
  });
});
