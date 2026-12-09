import { describe, expect, it } from 'vitest';
import { dominates, journalLoser, keptVersionId, nextVector, vectorOf } from './journal';
import type { JournalEntry } from './types';

const entry = (vv: Record<string, number>, stamp: string, extra: Partial<JournalEntry> = {}) =>
  ({
    id: 'e1',
    body: `cipher-${stamp}`,
    enc: { scheme: 'aes-256-gcm:1', iv: '', aid: 'e1', vv },
    deleted_at: null,
    field_hlc: { body: stamp, enc: stamp },
    ...extra,
  }) as unknown as JournalEntry;

describe('version vectors', () => {
  it('counts one more edit by this device and leaves the others', () => {
    expect(nextVector({}, 'a')).toEqual({ a: 1 });
    expect(nextVector({ a: 2, b: 1 }, 'a')).toEqual({ a: 3, b: 1 });
  });

  it('dominates when every count is covered', () => {
    expect(dominates({ a: 2, b: 1 }, { a: 1 })).toBe(true);
    expect(dominates({ a: 1 }, { a: 1, b: 1 })).toBe(false);
    expect(dominates({}, {})).toBe(true);
  });

  it('reads a damaged vector as empty', () => {
    expect(vectorOf({ enc: { vv: 'x' } })).toEqual({});
    expect(vectorOf({ enc: { vv: { a: -1, b: 'z', c: 2 } } })).toEqual({ c: 2 });
    expect(vectorOf({ enc: {} })).toEqual({});
  });
});

describe('journalLoser (plan rule 6)', () => {
  it('finds nothing when one edit was made from the other, however many edits apart', () => {
    const base = entry({ a: 1 }, '001');
    const later = entry({ a: 1, b: 30 }, '090');
    expect(journalLoser(base, later)).toBeNull();
    expect(journalLoser(later, base)).toBeNull();
  });

  it('finds nothing for the same version', () => {
    expect(journalLoser(entry({ a: 1 }, '001'), entry({ a: 1 }, '001'))).toBeNull();
  });

  it('keeps the earlier text when two devices edited beside each other', () => {
    const phone = entry({ a: 1, p: 1 }, '010');
    const laptop = entry({ a: 1, l: 1 }, '020');
    expect(journalLoser(phone, laptop)).toBe(phone);
    expect(journalLoser(laptop, phone)).toBe(phone);
  });

  it('a damaged vector is concurrent with an edited one: it errs towards keeping', () => {
    const odd = entry({}, '010', { enc: {} });
    const edited = entry({ a: 1 }, '020');
    expect(journalLoser(odd, edited)).toBe(odd);
  });

  it('ignores a deleted copy: a delete beats an edit and keeps its text for 30 days', () => {
    const gone = entry({ p: 1 }, '010', { deleted_at: '2026-12-01T00:00:00Z' });
    expect(journalLoser(gone, entry({ l: 1 }, '020'))).toBeNull();
    expect(journalLoser(entry({ l: 1 }, '020'), gone)).toBeNull();
  });
});

describe('keptVersionId', () => {
  it('is the same everywhere for the same entry and stamp, and differs otherwise', () => {
    expect(keptVersionId('e1', 's1')).toBe(keptVersionId('e1', 's1'));
    expect(keptVersionId('e1', 's1')).not.toBe(keptVersionId('e1', 's2'));
    expect(keptVersionId('e1', 's1')).not.toBe(keptVersionId('e2', 's1'));
  });

  it('is a well-formed UUID', () => {
    for (let i = 0; i < 50; i++)
      expect(keptVersionId(`e${i}`, `s${i}`)).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
  });
});
