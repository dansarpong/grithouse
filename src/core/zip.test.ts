import { describe, expect, it } from 'vitest';
import { crc32, zipStore } from './zip';
import { unzip } from './zip.test-helpers';

const enc = new TextEncoder();

describe('crc32', () => {
  it('matches the standard check values', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });
});

describe('zipStore', () => {
  it('stores each entry as is and reads back through the central directory', () => {
    const big = new Uint8Array(100_000).map((_, i) => (i * 7) & 0xff);
    const zip = zipStore([
      { name: 'a.csv', data: enc.encode('x,y\r\n1,2\r\n') },
      { name: 'é.csv', data: new Uint8Array() },
      { name: 'big.bin', data: big },
    ]);
    const got = unzip(zip);
    expect(got.map((e) => e.name)).toEqual(['a.csv', 'é.csv', 'big.bin']);
    expect(new TextDecoder().decode(got[0]!.data)).toBe('x,y\r\n1,2\r\n');
    expect(got[1]!.data).toHaveLength(0);
    expect(got[2]!.data).toEqual(big);
  });
  it('writes a valid empty archive', () => {
    expect(unzip(zipStore([]))).toEqual([]);
  });
  it('is the same bytes for the same entries and time', () => {
    const at = new Date(2026, 11, 8, 9, 0, 0);
    const e = [{ name: 'a', data: enc.encode('1') }];
    expect(zipStore(e, at)).toEqual(zipStore(e, at));
  });
});
