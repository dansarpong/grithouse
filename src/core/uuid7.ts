export type RandomBytes = (length: number) => Uint8Array;

const defaultRandom: RandomBytes = (length) => crypto.getRandomValues(new Uint8Array(length));

export interface Uuid7Generator {
  (): string;
}

const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

function format(b: Uint8Array): string {
  const h = Array.from(b, (x) => HEX[x]!).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * Creates a UUIDv7 generator (RFC 9562). IDs from one generator are strictly
 * increasing, even within the same millisecond or when the clock steps back:
 * the 12-bit rand_a field is used as a counter (method 1 of section 6.2).
 */
export function createUuid7(
  now: () => number = Date.now,
  random: RandomBytes = defaultRandom,
): Uuid7Generator {
  let lastMs = -1;
  let counter = 0;
  return () => {
    let ms = Math.max(now(), lastMs);
    const rnd = random(10);
    if (ms === lastMs) {
      counter += 1;
      if (counter > 0xfff) {
        ms += 1;
        counter = ((rnd[0]! << 8) | rnd[1]!) & 0x3ff;
      }
    } else {
      counter = ((rnd[0]! << 8) | rnd[1]!) & 0x3ff;
    }
    lastMs = ms;
    const b = new Uint8Array(16);
    const hi = Math.floor(ms / 2 ** 32);
    const lo = ms >>> 0;
    b[0] = (hi >>> 8) & 0xff;
    b[1] = hi & 0xff;
    b[2] = (lo >>> 24) & 0xff;
    b[3] = (lo >>> 16) & 0xff;
    b[4] = (lo >>> 8) & 0xff;
    b[5] = lo & 0xff;
    b[6] = 0x70 | ((counter >>> 8) & 0x0f);
    b[7] = counter & 0xff;
    b[8] = 0x80 | (rnd[2]! & 0x3f);
    b.set(rnd.subarray(3, 10), 9);
    return format(b);
  };
}

export const uuid7: Uuid7Generator = createUuid7();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

export function isUuid7(value: string): boolean {
  return isUuid(value) && value[14] === '7';
}

/** Unix milliseconds embedded in a UUIDv7. */
export function uuid7Timestamp(id: string): number {
  if (!isUuid7(id)) throw new Error(`Not a UUIDv7: ${id}`);
  return parseInt(id.slice(0, 8) + id.slice(9, 13), 16);
}
