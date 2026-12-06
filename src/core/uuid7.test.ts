import { describe, expect, it } from 'vitest';
import { createUuid7, isUuid, isUuid7, uuid7, uuid7Timestamp } from './uuid7';

const fixedRandom = (byte: number) => () => new Uint8Array(10).fill(byte);

describe('uuid7', () => {
  it('has the version 7 and RFC variant bits', () => {
    for (let i = 0; i < 200; i++) {
      const id = uuid7();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(isUuid7(id)).toBe(true);
    }
  });

  it('embeds the unix millisecond timestamp', () => {
    const gen = createUuid7(() => 1_765_000_000_123);
    expect(uuid7Timestamp(gen())).toBe(1_765_000_000_123);
  });

  it('matches the RFC 9562 layout for a known timestamp', () => {
    const gen = createUuid7(() => 0x017f22e279b0, fixedRandom(0));
    expect(gen().startsWith('017f22e2-79b0-7')).toBe(true);
  });

  it('is strictly increasing within one millisecond', () => {
    const gen = createUuid7(() => 5_000);
    const ids = Array.from({ length: 3000 }, () => gen());
    for (let i = 1; i < ids.length; i++) expect(ids[i]! > ids[i - 1]!).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('stays increasing when the clock steps backwards', () => {
    let t = 10_000;
    const gen = createUuid7(() => t);
    const a = gen();
    t = 1_000;
    const b = gen();
    expect(b > a).toBe(true);
    expect(uuid7Timestamp(b)).toBeGreaterThanOrEqual(10_000);
  });

  it('sorts by creation time across milliseconds', () => {
    let t = 1_000;
    const gen = createUuid7(() => t);
    const ids: string[] = [];
    for (let i = 0; i < 50; i++) {
      t += 1;
      ids.push(gen());
    }
    expect([...ids].sort()).toEqual(ids);
  });

  it('rolls into the next millisecond when the counter overflows', () => {
    const gen = createUuid7(() => 7_000, fixedRandom(0xff));
    const ids = Array.from({ length: 5000 }, () => gen());
    expect(uuid7Timestamp(ids.at(-1)!)).toBeGreaterThan(7_000);
    expect(new Set(ids).size).toBe(5000);
  });

  it('rejects non UUIDv7 values', () => {
    expect(isUuid('nope')).toBe(false);
    expect(isUuid7('123e4567-e89b-42d3-a456-426614174000')).toBe(false);
    expect(() => uuid7Timestamp('123e4567-e89b-42d3-a456-426614174000')).toThrow();
  });
});
