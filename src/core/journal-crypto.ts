import type { JournalEntry, JournalKey } from './types';

/**
 * Journal encryption (M8), WebCrypto only. The passphrase never leaves memory and no key is stored or
 * synced: the account keeps a salt and a verifier (`user_settings.journal_key`), the entry keeps a
 * ciphertext (`journal_entry.body`) and its parameters (`enc`).
 *
 * - PBKDF2-HMAC-SHA-256, 600,000 iterations (OWASP's 2023 floor for this hash), a 16-byte random salt.
 *   Slow on purpose: about a second on a phone, which is what a guess costs an attacker per try, per core.
 *   It is the one KDF every browser's WebCrypto has; Argon2 would need a library in the bundle.
 * - One derivation yields 512 bits: the first 256 are the AES-256-GCM key (imported non-extractable), the
 *   last 256 are the verifier. The verifier is therefore independent of the key and reveals nothing of it.
 * - Each save encrypts the title, body and tags as JSON under a fresh random 96-bit IV, bound to the entry by its
 *   id as additional data, so the server can't move a ciphertext from one entry to another.
 * - The passphrase is NFKC-normalised first, so a passphrase typed on two platforms derives one key.
 */
export const KDF_ITERATIONS = 600_000;
export const KDF_ID = `pbkdf2-sha256:${KDF_ITERATIONS}:1`;
export const MIN_PASSPHRASE = 8;
export const SCHEME = 'aes-256-gcm:1';

const SALT_BYTES = 16;
const IV_BYTES = 12;

/** What an entry's `enc` column holds. `vv` is the version vector the conflict rule reads. */
export interface EntryEnc {
  scheme: string;
  /** Base64 IV. */
  iv: string;
  /** The entry id the ciphertext was made for (a kept version is a new row under its original's id). */
  aid: string;
  /** Edits made on each device so far, counting this one: `{ [device id]: n }`. */
  vv: Record<string, number>;
  [key: string]: unknown;
}

export interface EntryText {
  title: string;
  body: string;
  /** Inside the ciphertext with the text: the server never sees a tag (the design's default, owner to confirm). */
  tags: string[];
}

export class JournalCryptoError extends Error {
  constructor(
    readonly kind: 'unsupported' | 'wrong-passphrase' | 'unreadable' | 'too-short',
    message: string,
  ) {
    super(message);
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const s = atob(text);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

const normalise = (passphrase: string) => passphrase.normalize('NFKC');

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey(
    'raw',
    enc.encode(normalise(passphrase)),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
      base,
      512,
    ),
  );
  const key = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, [
    'encrypt',
    'decrypt',
  ]);
  return { key, verifier: toBase64(bits.slice(32)) };
}

function iterationsOf(kdf: string): number {
  const match = /^pbkdf2-sha256:(\d{1,9}):1$/.exec(kdf);
  if (!match) throw new JournalCryptoError('unsupported', `Unknown key scheme: ${kdf}`);
  const n = Number(match[1]);
  if (n < 100_000) throw new JournalCryptoError('unsupported', 'Key scheme is too weak');
  return n;
}

/** Whether this browser can do it: WebCrypto exists only on secure origins. */
export const cryptoAvailable = (): boolean =>
  typeof crypto !== 'undefined' && !!crypto.subtle && typeof crypto.getRandomValues === 'function';

/** Turn the journal on: a new salt, the key and the check to store. */
export async function createJournalKey(
  passphrase: string,
): Promise<{ key: CryptoKey; check: JournalKey }> {
  if ([...normalise(passphrase)].length < MIN_PASSPHRASE)
    throw new JournalCryptoError('too-short', `A passphrase needs ${MIN_PASSPHRASE} characters`);
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const { key, verifier } = await derive(passphrase, salt, KDF_ITERATIONS);
  return { key, check: { salt: toBase64(salt), verifier, kdf: KDF_ID } };
}

/** The key for a passphrase, or a `wrong-passphrase` error when it doesn't match the stored check. */
export async function unlockJournalKey(passphrase: string, check: JournalKey): Promise<CryptoKey> {
  const iterations = iterationsOf(check.kdf);
  const { key, verifier } = await derive(passphrase, fromBase64(check.salt), iterations);
  if (verifier !== check.verifier)
    throw new JournalCryptoError('wrong-passphrase', 'That passphrase does not open the journal');
  return key;
}

const aad = (id: string) => enc.encode(`grithouse.journal.v1:${id}`);

/** Encrypt an entry's text. `vv` is the new version vector; `aid` the entry id it is bound to. */
export async function encryptEntry(
  key: CryptoKey,
  text: EntryText,
  aid: string,
  vv: Record<string, number>,
): Promise<{ body: string; enc: EntryEnc }> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: aad(aid) },
    key,
    enc.encode(JSON.stringify({ t: text.title, b: text.body, g: text.tags })),
  );
  return {
    body: toBase64(new Uint8Array(cipher)),
    enc: { scheme: SCHEME, iv: toBase64(iv), aid, vv },
  };
}

/** Decrypt an entry. An `unreadable` error means the wrong key, a damaged value or a moved ciphertext. */
export async function decryptEntry(
  key: CryptoKey,
  entry: Pick<JournalEntry, 'id' | 'body' | 'enc' | 'conflict_of'>,
): Promise<EntryText> {
  const e = entry.enc as Partial<EntryEnc>;
  if (e.scheme !== SCHEME) throw new JournalCryptoError('unsupported', 'Unknown entry scheme');
  if (typeof e.iv !== 'string' || typeof e.aid !== 'string')
    throw new JournalCryptoError('unreadable', 'Entry is damaged');
  // A kept version is a new row carrying its original's ciphertext, so its id may differ from `aid`
  // only when it points at that original.
  if (e.aid !== entry.id && e.aid !== entry.conflict_of)
    throw new JournalCryptoError('unreadable', 'Entry does not belong to this row');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(e.iv), additionalData: aad(e.aid) },
      key,
      fromBase64(entry.body),
    );
    const parsed = JSON.parse(dec.decode(plain)) as { t?: unknown; b?: unknown; g?: unknown };
    if (typeof parsed.t !== 'string' || typeof parsed.b !== 'string') throw new Error('shape');
    const tags = Array.isArray(parsed.g) ? parsed.g.filter((x) => typeof x === 'string') : [];
    return { title: parsed.t, body: parsed.b, tags };
  } catch {
    throw new JournalCryptoError('unreadable', 'Entry could not be decrypted');
  }
}
