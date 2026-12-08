export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

let table: Uint32Array | undefined;

/** CRC-32 (IEEE), as a zip stores it. */
export function crc32(data: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const MAX = 0xffffffff;

/** The DOS date and time a zip entry carries, from the local fields of `at` (2 s steps, 1980 on). */
function dosStamp(at: Date): { time: number; date: number } {
  const year = Math.max(1980, at.getFullYear());
  return {
    time: (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate(),
  };
}

/**
 * A zip with every entry stored as is (no compression): local headers, then the central directory.
 * Names are UTF-8. Entries and sizes beyond the plain 32-bit format throw, never write a bad file.
 */
export function zipStore(entries: readonly ZipEntry[], at: Date = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const { time, date } = dosStamp(at);
  const names = entries.map((e) => enc.encode(e.name));
  let size = 22;
  for (const [i, e] of entries.entries()) size += 30 + 46 + 2 * names[i]!.length + e.data.length;
  if (entries.length > 0xffff || size > MAX) throw new RangeError('The archive is too large');
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  const central: number[] = [];
  let at32 = 0;
  const put = (bytes: Uint8Array) => {
    out.set(bytes, at32);
    at32 += bytes.length;
  };
  const u16 = (v: number) => {
    view.setUint16(at32, v, true);
    at32 += 2;
  };
  const u32 = (v: number) => {
    view.setUint32(at32, v, true);
    at32 += 4;
  };
  const crcs = entries.map((e) => crc32(e.data));
  for (const [i, e] of entries.entries()) {
    central.push(at32);
    u32(0x04034b50);
    u16(20); // version needed
    u16(0x0800); // UTF-8 names
    u16(0); // stored
    u16(time);
    u16(date);
    u32(crcs[i]!);
    u32(e.data.length);
    u32(e.data.length);
    u16(names[i]!.length);
    u16(0);
    put(names[i]!);
    put(e.data);
  }
  const start = at32;
  for (const [i, e] of entries.entries()) {
    u32(0x02014b50);
    u16(20); // made by
    u16(20); // version needed
    u16(0x0800);
    u16(0);
    u16(time);
    u16(date);
    u32(crcs[i]!);
    u32(e.data.length);
    u32(e.data.length);
    u16(names[i]!.length);
    u16(0); // extra
    u16(0); // comment
    u16(0); // disk
    u16(0); // internal attributes
    u32(0); // external attributes
    u32(central[i]!);
    put(names[i]!);
  }
  const dirSize = at32 - start;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(entries.length);
  u16(entries.length);
  u32(dirSize);
  u32(start);
  u16(0);
  return out;
}
