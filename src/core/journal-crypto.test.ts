import { beforeAll, describe, expect, it } from 'vitest';
import {
  createJournalKey,
  decryptEntry,
  encryptEntry,
  fromBase64,
  JournalCryptoError,
  KDF_ID,
  MIN_PASSPHRASE,
  unlockJournalKey,
} from './journal-crypto';
import type { JournalEntry, JournalKey } from './types';

const PASS = 'correct horse battery staple';
const ID = '0190aaaa-0000-7000-8000-000000000001';
let key: CryptoKey;
let check: JournalKey;
beforeAll(async () => {
  ({ key, check } = await createJournalKey(PASS));
});

const row = (sealed: { body: string; enc: object }, id = ID, conflict_of: string | null = null) =>
  ({ id, body: sealed.body, enc: sealed.enc, conflict_of }) as Pick<
    JournalEntry,
    'id' | 'body' | 'enc' | 'conflict_of'
  >;

describe('journal key', () => {
  it('stores only a salt, a verifier and the scheme', () => {
    expect(Object.keys(check).sort()).toEqual(['kdf', 'salt', 'verifier']);
    expect(check.kdf).toBe(KDF_ID);
    expect(fromBase64(check.salt)).toHaveLength(16);
    expect(fromBase64(check.verifier)).toHaveLength(32);
    expect(JSON.stringify(check)).not.toContain(PASS);
  });

  it('is non-extractable, so the raw key never leaves WebCrypto', async () => {
    expect(key.extractable).toBe(false);
    await expect(crypto.subtle.exportKey('raw', key)).rejects.toThrow();
  });

  it('unlocks with the passphrase and refuses another', async () => {
    const again = await unlockJournalKey(PASS, check);
    const sealed = await encryptEntry(key, { title: 't', body: 'b', tags: [] }, ID, { d: 1 });
    expect(await decryptEntry(again, row(sealed))).toEqual({ title: 't', body: 'b', tags: [] });
    await expect(unlockJournalKey(`${PASS}!`, check)).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
  });

  it('treats one passphrase typed in two Unicode forms as the same', async () => {
    const composed = 'café society of readers';
    const decomposed = 'café society of readers';
    const made = await createJournalKey(composed);
    await expect(unlockJournalKey(decomposed, made.check)).resolves.toBeDefined();
  });

  it('uses a new salt each time, so two accounts with one passphrase differ', async () => {
    const other = await createJournalKey(PASS);
    expect(other.check.salt).not.toBe(check.salt);
    expect(other.check.verifier).not.toBe(check.verifier);
  });

  it('refuses a short passphrase', async () => {
    await expect(createJournalKey('a'.repeat(MIN_PASSPHRASE - 1))).rejects.toMatchObject({
      kind: 'too-short',
    });
    await expect(createJournalKey('a'.repeat(MIN_PASSPHRASE))).resolves.toBeDefined();
  });

  it('refuses a scheme it does not know or one weakened to few iterations', async () => {
    for (const kdf of ['scrypt:1', 'pbkdf2-sha256:1000:1', 'pbkdf2-sha256:600000:2'])
      await expect(unlockJournalKey(PASS, { ...check, kdf })).rejects.toMatchObject({
        kind: 'unsupported',
      });
  });
});

describe('entry encryption', () => {
  it('round-trips unicode text and keeps the plain text out of the stored value', async () => {
    const text = {
      title: 'Sunday',
      body: 'Good week. \u{1F600} naïve café\n\nNext: sleep.',
      tags: ['work', 'health'],
    };
    const sealed = await encryptEntry(key, text, ID, { d: 1 });
    expect(sealed.body).not.toContain('Sunday');
    expect(atob(sealed.body)).not.toContain('work');
    expect(atob(sealed.body)).not.toContain('Good week');
    expect(JSON.stringify(sealed.enc)).not.toContain('Sunday');
    expect(await decryptEntry(key, row(sealed))).toEqual(text);
  });

  it('uses a fresh IV every time', async () => {
    const a = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    const b = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    expect(a.enc.iv).not.toBe(b.enc.iv);
    expect(a.body).not.toBe(b.body);
  });

  it('detects a changed ciphertext', async () => {
    const sealed = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    const bytes = fromBase64(sealed.body);
    bytes[0] = bytes[0]! ^ 1;
    const tampered = { ...sealed, body: btoa(String.fromCharCode(...bytes)) };
    await expect(decryptEntry(key, row(tampered))).rejects.toMatchObject({ kind: 'unreadable' });
  });

  it('refuses a ciphertext moved to another entry', async () => {
    const sealed = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    const moved = '0190aaaa-0000-7000-8000-000000000002';
    await expect(decryptEntry(key, row(sealed, moved))).rejects.toMatchObject({
      kind: 'unreadable',
    });
    // Forging the bound id in enc doesn't help: the ciphertext was made for the first one.
    const forged = { body: sealed.body, enc: { ...sealed.enc, aid: moved } };
    await expect(decryptEntry(key, row(forged, moved))).rejects.toMatchObject({
      kind: 'unreadable',
    });
  });

  it('reads a kept version under its own id because it points at the original', async () => {
    const sealed = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    const copy = '0190aaaa-0000-7000-8000-0000000000cc';
    expect(await decryptEntry(key, row(sealed, copy, ID))).toEqual({
      title: 'x',
      body: 'y',
      tags: [],
    });
  });

  it('refuses the wrong key and an unknown scheme', async () => {
    const other = (await createJournalKey('another long passphrase')).key;
    const sealed = await encryptEntry(key, { title: 'x', body: 'y', tags: [] }, ID, {});
    await expect(decryptEntry(other, row(sealed))).rejects.toBeInstanceOf(JournalCryptoError);
    await expect(
      decryptEntry(key, row({ body: sealed.body, enc: { ...sealed.enc, scheme: 'x' } })),
    ).rejects.toMatchObject({ kind: 'unsupported' });
  });
});

describe('changing the passphrase', () => {
  it('opens both keys with either passphrase until it is finished', async () => {
    const { beginChange, openJournal, finishedCheck, keyFor, kidOf } =
      await import('./journal-crypto');
    const NEW = 'a brand new passphrase';
    const { check: pending, keys } = await beginChange(PASS, check, NEW);
    expect(pending.pending).toBeDefined();
    expect(JSON.stringify(pending)).not.toContain(PASS);
    const oldSealed = await encryptEntry(
      keys.previous!.key,
      { title: 'o', body: 'o', tags: [] },
      ID,
      {},
      kidOf(check),
    );
    const newSealed = await encryptEntry(
      keys.current.key,
      { title: 'n', body: 'n', tags: [] },
      ID,
      {},
      kidOf(pending),
    );
    for (const phrase of [PASS, NEW]) {
      const ring = await openJournal(phrase, pending);
      expect(await decryptEntry(keyFor(ring, row(oldSealed))!, row(oldSealed))).toMatchObject({
        title: 'o',
      });
      expect(await decryptEntry(keyFor(ring, row(newSealed))!, row(newSealed))).toMatchObject({
        title: 'n',
      });
    }
    await expect(openJournal('neither of them', pending)).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
    // Finished: only the new passphrase opens it, and only the new key.
    const done = finishedCheck(pending);
    const ring = await openJournal(NEW, done);
    expect(ring.previous).toBeNull();
    expect(keyFor(ring, row(oldSealed))).toBeNull();
    await expect(openJournal(PASS, done)).rejects.toMatchObject({ kind: 'wrong-passphrase' });
  });

  it('refuses a wrong current passphrase and a short new one', async () => {
    const { beginChange } = await import('./journal-crypto');
    await expect(beginChange('not it at all', check, 'a long enough one')).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
    await expect(beginChange(PASS, check, 'short')).rejects.toMatchObject({ kind: 'too-short' });
  });

  it('tells a newer scheme from a damaged check', async () => {
    const { checkState } = await import('./journal-crypto');
    expect(checkState(check)).toBe('ok');
    expect(checkState({ ...check, kdf: 'argon2id:3:1' })).toBe('newer');
    expect(checkState({ ...check, kdf: 'pbkdf2-sha256:600000:2' })).toBe('newer');
    expect(checkState({ salt: 1 })).toBe('damaged');
    expect(checkState({ ...check, kdf: 'garbage' })).toBe('damaged');
    expect(checkState(null)).toBe('damaged');
  });
});
