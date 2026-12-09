import type { EntryEnc } from './journal-crypto';
import type { JournalEntry } from './types';

type Vector = Record<string, number>;

export function vectorOf(entry: Pick<JournalEntry, 'enc'>): Vector {
  const raw = (entry.enc as Partial<EntryEnc>).vv;
  if (!raw || typeof raw !== 'object') return {};
  const out: Vector = {};
  for (const [device, n] of Object.entries(raw)) if (Number.isInteger(n) && n > 0) out[device] = n;
  return out;
}

/** The vector of an edit made on `deviceId` on top of `base`: one more edit by this device. */
export function nextVector(base: Vector, deviceId: string): Vector {
  return { ...base, [deviceId]: (base[deviceId] ?? 0) + 1 };
}

/** Whether `a` has seen everything `b` has (every device's count in `b` is in `a`). */
export function dominates(a: Vector, b: Vector): boolean {
  return Object.entries(b).every(([device, n]) => (a[device] ?? 0) >= n);
}

/**
 * Plan rule 6: journal text is never silently overwritten. Two copies of an entry meet (`local` stored,
 * `remote` pulled). The text merges as one unit by the newer stamp (`field_hlc.body`, the same rule as the
 * database trigger), so one of them would be lost unless one was made from the other. Each edit carries
 * the version vector of the edit it was made on, so "made from" is exact: if either vector covers the
 * other, the older text is an ancestor of the newer and nothing is lost. If neither does, the two devices
 * edited the entry without seeing each other ("edited on two devices"): the later stamp becomes current
 * and this returns the other as the `loser`, to be kept as a version of the entry.
 *
 * It errs towards keeping: every saved text has at least one edit in its vector, so a missing or
 * unreadable vector is concurrent with anything. A deleted copy never conflicts (a delete beats an edit, and keeps its text
 * for the 30 days it can be restored).
 */
export function journalLoser(local: JournalEntry, remote: JournalEntry): JournalEntry | null {
  if (local.deleted_at !== null || remote.deleted_at !== null) return null;
  const ls = local.field_hlc.body ?? '';
  const rs = remote.field_hlc.body ?? '';
  if (ls === rs) return null;
  const lv = vectorOf(local);
  const rv = vectorOf(remote);
  const known = Object.keys(lv).length > 0 && Object.keys(rv).length > 0;
  if (known && (dominates(lv, rv) || dominates(rv, lv))) return null;
  return rs > ls ? local : remote;
}

/** cyrb128: a small synchronous 128-bit hash (not cryptographic, only used to name a row). */
function hash128(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

/**
 * The id of the kept version of one entry's text: the same on every device that finds the conflict, so
 * two devices that both keep the loser write one row, not two. It is synchronous because it runs inside
 * the pull's IndexedDB transaction, where awaiting WebCrypto would end the transaction. Laid out as a
 * UUID (version nibble 8, variant 10); 122 bits of a hash of the entry id and the losing text's stamp.
 */
export function keptVersionId(entryId: string, loserBodyStamp: string): string {
  const [a, b, c, d] = hash128(`${entryId}|${loserBodyStamp}`);
  const h = (n: number) => n.toString(16).padStart(8, '0');
  const x = h(a) + h(b) + h(c) + h(d);
  const variant = ((parseInt(x[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-8${x.slice(13, 16)}-${variant}${x.slice(17, 20)}-${x.slice(20, 32)}`;
}

/** An entry that is a kept version, not a current one. */
export const isKeptVersion = (entry: Pick<JournalEntry, 'conflict_of'>): boolean =>
  entry.conflict_of !== null;
