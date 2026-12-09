import 'fake-indexeddb/auto';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { computeXp } from '../core';
import { decryptEntry } from '../core/journal-crypto';
import {
  createDb,
  createJournalEntry,
  deleteJournalEntry,
  loadGame,
  loadJournalEntries,
  eraseJournal,
  loadRecordContext,
  openJournalFor,
  reencryptEntries,
  rowsToReencrypt,
  startPassphraseChange,
  restoreJournalEntry,
  turnOnJournal,
  unlockJournal,
  updateJournalEntry,
  type GritDb,
} from '../db';
import { SyncEngine } from './engine';
import { FakeRemote, FakeServer } from './fake-remote';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
const TODAY = '2026-12-09';
const PASS = 'a long journal passphrase';
let n = 0;
const dbs: GritDb[] = [];
const engines: SyncEngine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.stop();
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

async function device(server: FakeServer) {
  const db = createDb(`journal-${n++}`);
  dbs.push(db);
  const ctx = await loadRecordContext(db, USER);
  const engine = new SyncEngine({
    db,
    ctx,
    remote: new FakeRemote(server, USER),
    locks: null,
    channel: null,
    pollMs: 60_000,
    online: () => true,
  });
  engines.push(engine);
  return { db, ctx, engine };
}
type Device = Awaited<ReturnType<typeof device>>;
const sync = async (...ds: Device[]) => {
  for (const d of ds) await d.engine.syncNow({ pull: true });
};

/** Device A turns the journal on and both devices unlock it, as a second device would after sign-in. */
async function pair() {
  const server = new FakeServer();
  const a = await device(server);
  const keyA = await turnOnJournal(a.db, a.ctx, PASS);
  await sync(a);
  const b = await device(server);
  await sync(b);
  const keyB = await unlockJournal(b.db, USER, PASS);
  return { server, a, b, keyA, keyB };
}
const texts = async (d: Device, key: CryptoKey) =>
  Promise.all(
    (await loadJournalEntries(d.db)).map(async (e) => ({
      ...(await decryptEntry(key, e)),
      kept: e.conflict_of !== null,
    })),
  );

describe('journal across two devices', () => {
  let pre: Awaited<ReturnType<typeof pair>>;
  beforeAll(async () => {
    pre = await pair();
  });

  it('syncs only ciphertext: the server never holds the text, the passphrase or a key', async () => {
    const { server, a, b, keyA, keyB } = pre;
    await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: 'Secret title', body: 'Secret body text', tags: ['secret-tag'], local_date: TODAY },
      TODAY,
    );
    await sync(a, b);
    const wire = JSON.stringify([
      server.rows('journal_entry'),
      server.rows('user_settings'),
      server.rows('activity_event'),
    ]);
    expect(wire).not.toMatch(/Secret|secret-tag/);
    expect(wire).not.toContain(PASS);
    const stored = JSON.stringify(await a.db.journal_entry.toArray());
    expect(stored).not.toMatch(/Secret|secret-tag/);
    expect(await texts(b, keyB)).toEqual([
      { title: 'Secret title', body: 'Secret body text', tags: ['secret-tag'], kept: false },
    ]);
    // The outbox holds field names, not text.
    expect(JSON.stringify(await a.db.outbox.toArray())).not.toMatch(/Secret/);
  });
});

describe('plan rule 6: two devices edited one entry', () => {
  async function setup() {
    const { server, a, b, keyA, keyB } = await pair();
    const entry = await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: 'Sunday notes', body: 'Start', tags: [], local_date: TODAY },
      TODAY,
    );
    await sync(a, b);
    return { server, a, b, keyA, keyB, id: entry.id };
  }
  const edit = (d: Device, key: CryptoKey, id: string, body: string) =>
    updateJournalEntry(
      d.db,
      d.ctx,
      key,
      id,
      { text: { title: 'Sunday notes', body, tags: [] } },
      TODAY,
    );

  it.each([
    ['phone first', 'a'],
    ['laptop first', 'b'],
  ])('keeps both texts and converges when the edits are made offline (%s)', async (_n, first) => {
    const { server, a, b, keyA, keyB, id } = await setup();
    const order = first === 'a' ? [a, b] : [b, a];
    // Both edit while offline, the first device earlier in time.
    await edit(order[0]!, order[0] === a ? keyA : keyB, id, 'First edit');
    await new Promise((r) => setTimeout(r, 5));
    await edit(order[1]!, order[1] === a ? keyA : keyB, id, 'Second edit');
    await sync(a, b);
    await sync(a, b);
    await sync(a, b);
    for (const [d, key] of [
      [a, keyA],
      [b, keyB],
    ] as const) {
      const rows = await texts(d, key);
      expect(rows.map((r) => r.body).sort()).toEqual(['First edit', 'Second edit']);
      // The later edit is current, the earlier one kept: nothing was lost.
      expect(rows.find((r) => !r.kept)!.body).toBe('Second edit');
      expect(rows.find((r) => r.kept)!.body).toBe('First edit');
    }
    // One kept row on the server, not one per device.
    expect(server.rows('journal_entry').filter((r) => r.conflict_of !== null)).toHaveLength(1);
    expect((await a.db.journal_entry.toArray()).map((e) => e.id).sort()).toEqual(
      (await b.db.journal_entry.toArray()).map((e) => e.id).sort(),
    );
  });

  it('keeps nothing extra for edits made one after the other, however many', async () => {
    const { a, b, keyA, keyB, id } = await setup();
    for (let i = 0; i < 12; i++) await edit(a, keyA, id, `A${i}`);
    await sync(a, b);
    await edit(b, keyB, id, 'B after A');
    await sync(b, a);
    expect(await texts(a, keyA)).toEqual([
      { title: 'Sunday notes', body: 'B after A', tags: [], kept: false },
    ]);
    expect(await texts(b, keyB)).toHaveLength(1);
  });

  it('keeps nothing extra when a device catches up over many edits it never saw', async () => {
    const { a, b, keyA, id } = await setup();
    for (let i = 0; i < 30; i++) await edit(a, keyA, id, `A${i}`);
    await sync(a, b);
    expect(await b.db.journal_entry.count()).toBe(1);
  });

  it('keeps the earlier version when the later one is pushed first', async () => {
    const { a, b, keyA, keyB, id } = await setup();
    await edit(a, keyA, id, 'Phone text');
    await new Promise((r) => setTimeout(r, 5));
    await edit(b, keyB, id, 'Laptop text');
    await sync(b); // the later edit reaches the server first
    await sync(a);
    await sync(b);
    const rows = await texts(a, keyA);
    expect(rows.map((r) => r.body).sort()).toEqual(['Laptop text', 'Phone text']);
    expect(rows.find((r) => !r.kept)!.body).toBe('Laptop text');
  });

  it('three devices editing at once lose nothing', async () => {
    const { server, a, b, keyA, keyB, id } = await setup();
    const c = await device(server);
    await sync(c);
    const keyC = await unlockJournal(c.db, USER, PASS);
    for (const [d, k, t] of [
      [a, keyA, 'one'],
      [b, keyB, 'two'],
      [c, keyC, 'three'],
    ] as const) {
      await edit(d, k, id, t);
      await new Promise((r) => setTimeout(r, 3));
    }
    for (let i = 0; i < 5; i++) await sync(a, b, c);
    for (const [name, d, k] of [
      ['a', a, keyA],
      ['b', b, keyB],
      ['c', c, keyC],
    ] as const)
      expect([name, ...(await texts(d, k)).map((r) => r.body).sort()]).toEqual([
        name,
        'one',
        'three',
        'two',
      ]);
  });

  it('a date change on one device and a text edit on another is not a conflict', async () => {
    const { a, b, keyA, keyB, id } = await setup();
    await updateJournalEntry(a.db, a.ctx, keyA, id, { local_date: '2026-12-01' }, TODAY);
    await edit(b, keyB, id, 'Edited text');
    await sync(a, b);
    await sync(a, b);
    expect(await texts(a, keyA)).toEqual([
      { title: 'Sunday notes', body: 'Edited text', tags: [], kept: false },
    ]);
    expect((await a.db.journal_entry.get(id))!.local_date).toBe('2026-12-01');
  });

  it('a delete on one device beats an edit on the other without a kept version', async () => {
    const { a, b, keyB, id } = await setup();
    await deleteJournalEntry(a.db, a.ctx, id);
    await edit(b, keyB, id, 'Edited while deleted elsewhere');
    await sync(a, b);
    await sync(a, b);
    expect(await loadJournalEntries(a.db)).toHaveLength(0);
    expect(await b.db.journal_entry.count()).toBe(1);
  });
});

describe('journal XP', () => {
  async function xp(d: Device) {
    const g = await loadGame(d.db, USER, TODAY);
    return computeXp({
      ticks: [],
      schedulesOf: () => [],
      links: [],
      moodDates: [],
      journalEvents: g.xp.journalEvents,
      weekStart: 1,
      today: TODAY,
    }).total;
  }

  it('pays 5 once per day, even across entries, edits, deletes, restores and two devices', async () => {
    const { a, b, keyA, keyB } = await pair();
    const e = await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: 'Day', body: 'text', tags: [], local_date: TODAY },
      TODAY,
    );
    await updateJournalEntry(
      a.db,
      a.ctx,
      keyA,
      e.id,
      { text: { title: 'Day', body: 'more', tags: [] } },
      TODAY,
    );
    await deleteJournalEntry(a.db, a.ctx, e.id);
    await restoreJournalEntry(a.db, a.ctx, e.id);
    expect(await xp(a)).toBe(5);
    await sync(a, b);
    await updateJournalEntry(
      b.db,
      b.ctx,
      keyB,
      e.id,
      { text: { title: 'Day', body: 'b', tags: [] } },
      TODAY,
    );
    await createJournalEntry(
      b.db,
      b.ctx,
      keyB,
      { title: '', body: 'another today', tags: [], local_date: '2026-12-01' },
      TODAY,
    );
    await sync(b, a);
    expect(await xp(a)).toBe(5);
    expect(await xp(b)).toBe(5);
    // Deleting every entry keeps the day's XP.
    await deleteJournalEntry(a.db, a.ctx, e.id);
    expect(await xp(a)).toBe(5);
    // A later day pays again.
    await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: '', body: 'tomorrow', tags: [], local_date: '2026-12-10' },
      '2026-12-10',
    );
    expect(await xp(a)).toBe(10);
  });

  it('pays nothing for an empty entry until it holds text', async () => {
    const { a, keyA } = await pair();
    const e = await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: '', body: '  ', tags: [], local_date: TODAY },
      TODAY,
    );
    expect(await xp(a)).toBe(0);
    await updateJournalEntry(
      a.db,
      a.ctx,
      keyA,
      e.id,
      { text: { title: '', body: 'now', tags: [] } },
      TODAY,
    );
    expect(await xp(a)).toBe(5);
  });
});

describe('turning the journal on', () => {
  it('refuses when the account already has a key, and a wrong passphrase never unlocks', async () => {
    const { a, b } = await pair();
    await expect(turnOnJournal(a.db, a.ctx, 'a different passphrase')).rejects.toThrow(
      /already on/,
    );
    await expect(turnOnJournal(b.db, b.ctx, 'a different passphrase')).rejects.toThrow(
      /already on/,
    );
    await expect(unlockJournal(b.db, USER, 'wrong passphrase!')).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
  });

  it('replaces the key only when asked and no entry is left (Start again, #130)', async () => {
    const { a } = await pair();
    const key = await turnOnJournal(a.db, a.ctx, 'a different passphrase', true);
    expect(key).toBeTruthy();
    await expect(unlockJournal(a.db, USER, 'a different passphrase')).resolves.toBeTruthy();
    await expect(unlockJournal(a.db, USER, PASS)).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
    const k = { kid: 'k', key };
    await createJournalEntry(
      a.db,
      a.ctx,
      k,
      { title: 't', body: 'b', tags: [], local_date: TODAY },
      TODAY,
    );
    await expect(turnOnJournal(a.db, a.ctx, 'yet another passphrase', true)).rejects.toThrow(
      /already on/,
    );
  });
});

describe('changing the passphrase and starting again', () => {
  const NEW = 'the new passphrase';
  it('re-encrypts in steps, survives an interruption and finishes on another passphrase', async () => {
    const { a, b } = await pair();
    const ringA = await openJournalFor(a.db, USER, PASS);
    for (let i = 0; i < 5; i++)
      await createJournalEntry(
        a.db,
        a.ctx,
        ringA.current,
        { title: `T${i}`, body: `body ${i}`, tags: ['x'], local_date: TODAY },
        TODAY,
      );
    await sync(a, b);
    const ring = await startPassphraseChange(a.db, a.ctx, PASS, NEW);
    expect(await rowsToReencrypt(a.db, ring)).toHaveLength(5);
    // Interrupted after 2: a later session opens with the OLD passphrase and carries on.
    expect(await reencryptEntries(a.db, a.ctx, ring, 2)).toBe(3);
    const again = await openJournalFor(a.db, USER, PASS);
    expect(again.previous).not.toBeNull();
    expect(await reencryptEntries(a.db, a.ctx, again, 20)).toBe(0);
    expect((await a.db.user_settings.get(`${USER}`))!.journal_key!.pending).toBeUndefined();
    await sync(a, b);
    await sync(a, b);
    // The other device, still on the old key, now needs the new passphrase.
    await expect(openJournalFor(b.db, USER, PASS)).rejects.toMatchObject({
      kind: 'wrong-passphrase',
    });
    const ringB = await openJournalFor(b.db, USER, NEW);
    const rows = await loadJournalEntries(b.db);
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      const t = await decryptEntry(ringB.current.key, r);
      expect(t.tags).toEqual(['x']);
    }
  });

  it('start again erases every entry and the key check, on every device', async () => {
    const { a, b, keyA } = await pair();
    await createJournalEntry(
      a.db,
      a.ctx,
      keyA,
      { title: 'gone', body: 'soon', tags: [], local_date: TODAY },
      TODAY,
    );
    await sync(a, b);
    await eraseJournal(a.db, a.ctx);
    await sync(a, b);
    await sync(a, b);
    expect(await loadJournalEntries(b.db)).toHaveLength(0);
    expect((await b.db.user_settings.get(USER))!.journal_key).toBeNull();
    expect((await b.db.journal_entry.toArray()).every((r) => r.body === '')).toBe(true);
    await expect(openJournalFor(b.db, USER, PASS)).rejects.toThrow();
  });
});
