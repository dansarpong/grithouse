import 'fake-indexeddb/auto';
import { createHabit, updateHabit } from '../db/habit-write';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAppendOnly,
  dayState,
  formatHlc,
  type ActivityEvent,
  type Checkin,
  type Habit,
} from '../core';
import {
  appendRecord,
  createDb,
  readCursor,
  deleteHabit,
  loadRecordContext,
  setArchived,
  setCheckin,
  type GritDb,
  type HabitInput,
} from '../db';
import { PULL_PAGE, SyncEngine } from './engine';
import { FakeRemote, FakeServer } from './fake-remote';
import { RemoteError } from './remote';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
const OTHER = '0190bbbb-0000-7000-8000-0000000000bb';
const TODAY = '2026-12-06';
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

const input: HabitInput = {
  name: 'Workout',
  icon: 'flag',
  color: 'clay',
  when_cue: null,
  schedule: { rule: 'daily', times_per_week: null, days: null },
};

async function device(
  server: FakeServer,
  user: string | null = USER,
  wallClock: () => number = Date.now,
  now?: () => number,
) {
  const db = createDb(`sync-${n++}`);
  dbs.push(db);
  const ctx = await loadRecordContext(db, user ?? USER, wallClock);
  const remote = new FakeRemote(server, user);
  const engine = new SyncEngine({
    db,
    ctx,
    remote,
    locks: null,
    channel: null,
    pollMs: 60_000,
    online: () => true,
    now,
  });
  engines.push(engine);
  return { db, ctx, remote, engine };
}

type Device = Awaited<ReturnType<typeof device>>;

const sync = async (...ds: Device[]) => {
  for (const d of ds) await d.engine.syncNow({ pull: true });
};

describe('push and pull', () => {
  it('a new device pulls everything, across pages', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    for (let i = 0; i < PULL_PAGE + 80; i++)
      await setCheckin(
        a.db,
        a.ctx,
        habit.id,
        '2026-12-0' + (1 + (i % 6)),
        i % 2 === 0,
        '2026-12-06',
      ).catch(() => null);
    await sync(a);
    const checkins = server.rows('checkin').length;
    expect(checkins).toBeGreaterThan(0);

    // Bulk rows straight into the server, enough for a second page.
    for (let i = 0; i < PULL_PAGE + 80; i++)
      server.put(
        'mood_checkin',
        {
          id: `0190cccc-0000-7000-8000-${String(i).padStart(12, '0')}`,
          user_id: USER,
          created_hlc: formatHlc({ physical: Date.now(), counter: i, node: 'x' }),
          updated_hlc: formatHlc({ physical: Date.now(), counter: i, node: 'x' }),
          device_id: 'x',
          deleted_at: null,
          local_date: TODAY,
          mood: 3,
          energy: null,
        },
        `2026-12-06T10:30:00.${String(i + 1).padStart(6, '0')}Z`,
      );
    const b = await device(server);
    await sync(b);
    expect(await b.db.habit.count()).toBe(1);
    expect(await b.db.mood_checkin.count()).toBe(PULL_PAGE + 80);
    expect(await b.db.checkin.count()).toBe(checkins);
    expect(server.pulls.length).toBeGreaterThanOrEqual(3);
  });

  it('empties the outbox and counts nothing waiting once pushed', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    expect(await a.db.outbox.count()).toBe(2);
    await sync(a);
    expect(await a.db.outbox.count()).toBe(0);
    expect(a.engine.snapshot).toMatchObject({ failure: null, quarantined: 0 });
    expect(a.engine.snapshot.lastSyncedAt).not.toBeNull();
    expect(server.rows('habit')).toHaveLength(1);
    expect(server.rows('habit_schedule')).toHaveLength(1);
  });

  it('sends repeated edits of one record as one row', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await updateHabit(a.db, a.ctx, habit.id, { ...input, name: 'Run' }, TODAY);
    await updateHabit(a.db, a.ctx, habit.id, { ...input, name: 'Swim' }, TODAY);
    await sync(a);
    expect(server.pushes.filter((p) => p.table === 'habit')).toEqual([{ table: 'habit', rows: 1 }]);
    expect(server.get('habit', habit.id)?.name).toBe('Swim');
  });
});

describe('two devices editing offline converge', () => {
  async function pair() {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await sync(a);
    const b = await device(server);
    await sync(b);
    return { server, a, b, id: habit.id };
  }

  it('a tick on one and an untick on the other: the later event decides, on both', async () => {
    const { a, b, id } = await pair();
    await setCheckin(a.db, a.ctx, id, TODAY, true, TODAY);
    await sync(a, b);
    // Offline on both: B unticks, then A (later) ticks again... first make both see "done".
    await setCheckin(b.db, b.ctx, id, TODAY, false, TODAY);
    const early = await b.db.checkin.toArray();
    expect(early.some((c: Checkin) => c.action === 'remove')).toBe(true);
    await sync(b, a, b);
    const day = async (d: Device) => dayState(await d.db.checkin.toArray(), id, TODAY);
    expect(await day(a)).toBe('not_done');
    expect(await day(b)).toBe('not_done');

    // Concurrent: A ticks while B (not having synced) also ticks and unticks.
    await setCheckin(a.db, a.ctx, id, TODAY, true, TODAY);
    await setCheckin(b.db, b.ctx, id, '2026-12-05', true, TODAY);
    await setCheckin(b.db, b.ctx, id, '2026-12-05', false, TODAY);
    await sync(a, b, a);
    for (const d of [a, b]) {
      expect(await day(d)).toBe('done');
      expect(dayState(await d.db.checkin.toArray(), id, '2026-12-05')).toBe('not_done');
    }
    const ids = async (d: Device) =>
      (await d.db.checkin.toArray()).map((c: Checkin) => c.id).sort();
    expect(await ids(a)).toEqual(await ids(b));
  });

  it('a field edit against a delete: the delete wins and the edit survives with it', async () => {
    const { a, b, id, server } = await pair();
    await updateHabit(a.db, a.ctx, id, { ...input, name: 'Run' }, TODAY);
    await deleteHabit(b.db, b.ctx, id);
    await sync(a, b, a);
    for (const d of [a, b]) {
      const h = (await d.db.habit.get(id)) as Habit;
      expect(h.deleted_at).not.toBeNull();
      expect(h.name).toBe('Run');
    }
    expect(server.get('habit', id)?.deleted_at).not.toBeNull();
  });

  it('an archive against a rename: both survive', async () => {
    const { a, b, id } = await pair();
    await setArchived(a.db, a.ctx, id, true);
    await updateHabit(b.db, b.ctx, id, { ...input, name: 'Run' }, TODAY);
    await sync(a, b, a);
    for (const d of [a, b]) {
      const h = (await d.db.habit.get(id)) as Habit;
      expect(h).toMatchObject({ archived: true, name: 'Run' });
    }
  });

  it('a rename against a recolour: last writer per field, not per record', async () => {
    const { a, b, id } = await pair();
    await updateHabit(a.db, a.ctx, id, { ...input, name: 'Run' }, TODAY);
    await updateHabit(b.db, b.ctx, id, { ...input, color: 'sage' }, TODAY);
    await sync(a, b, a);
    for (const d of [a, b])
      expect(await d.db.habit.get(id)).toMatchObject({ name: 'Run', color: 'sage' });
  });

  it('a restore after a delete wins over the delete, and both devices agree', async () => {
    const { a, b, id } = await pair();
    await deleteHabit(a.db, a.ctx, id);
    await sync(a, b);
    const { restoreHabit } = await import('../db');
    await restoreHabit(b.db, b.ctx, id);
    await sync(b, a);
    for (const d of [a, b]) expect(((await d.db.habit.get(id)) as Habit).deleted_at).toBeNull();
  });

  it('a device whose clock is a day behind still orders by stamp, not by time', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server, USER, () => Date.now() - 86_400_000);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    const id = habit.id;
    await sync(a, b);
    await updateHabit(a.db, a.ctx, id, { ...input, name: 'Run' }, TODAY);
    await sync(a, b);
    // B's clock says a day ago, but it has seen A's stamp, so its edit still stamps after A's.
    await updateHabit(b.db, b.ctx, id, { ...input, name: 'Swim' }, TODAY);
    expect(((await b.db.habit.get(id)) as Habit).updated_hlc > habit.updated_hlc).toBe(true);
    await sync(b, a);
    for (const d of [a, b]) expect(((await d.db.habit.get(id)) as Habit).name).toBe('Swim');
  });

  it('a device whose clock is a day behind and has seen nothing loses to the newer edit', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server, USER, () => Date.now() - 86_400_000);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await sync(a, b);
    await updateHabit(b.db, b.ctx, habit.id, { ...input, name: 'Swim' }, TODAY);
    await updateHabit(a.db, a.ctx, habit.id, { ...input, name: 'Run' }, TODAY);
    await sync(b, a, b);
    for (const d of [a, b]) expect(((await d.db.habit.get(habit.id)) as Habit).name).toBe('Run');
  });
});

describe('poison rows', () => {
  it('quarantines a refused row, keeps pushing the rest, and never retries it as it stands', async () => {
    const server = new FakeServer();
    server.poison = (table, row) => table === 'habit' && row.name === 'BAD';
    const a = await device(server);
    const good = await createHabit(a.db, a.ctx, { ...input, name: 'Good' }, TODAY);
    const bad = await createHabit(a.db, a.ctx, { ...input, name: 'BAD' }, TODAY);
    const good2 = await createHabit(a.db, a.ctx, { ...input, name: 'Good 2' }, TODAY);
    await sync(a);
    expect(server.get('habit', good.habit.id)).toBeDefined();
    expect(server.get('habit', good2.habit.id)).toBeDefined();
    expect(server.get('habit', bad.habit.id)).toBeUndefined();
    expect(server.rows('habit_schedule')).toHaveLength(3);
    expect(await a.db.outbox.count()).toBe(0);
    expect(await a.db.quarantine.count()).toBe(1);
    expect((await a.db.quarantine.toArray())[0]).toMatchObject({
      table: 'habit',
      record_id: bad.habit.id,
      code: '23514',
    });
    expect(a.engine.snapshot).toMatchObject({ quarantined: 1, failure: null });
    expect(await a.db.habit.get(bad.habit.id)).toBeDefined();

    const pushesBefore = server.pushes.length;
    await sync(a);
    expect(server.pushes.length).toBe(pushesBefore);

    // Editing the record queues it again; once the server takes it, the quarantine clears.
    await updateHabit(a.db, a.ctx, bad.habit.id, { ...input, name: 'Fixed' }, TODAY);
    await sync(a);
    expect(server.get('habit', bad.habit.id)?.name).toBe('Fixed');
    expect(await a.db.quarantine.count()).toBe(0);
    expect(a.engine.snapshot.quarantined).toBe(0);
  });

  it('isolates the bad row of a large batch in a logarithmic number of requests', async () => {
    const server = new FakeServer();
    server.poison = (_t, row) => row.name === 'BAD';
    const a = await device(server);
    for (let i = 0; i < 40; i++)
      await createHabit(a.db, a.ctx, { ...input, name: i === 17 ? 'BAD' : `H${i}` }, TODAY);
    await sync(a);
    expect(server.rows('habit')).toHaveLength(39);
    expect(await a.db.quarantine.count()).toBe(1);
    expect(server.pushes.filter((p) => p.table === 'habit').length).toBeLessThanOrEqual(14);
  });
});

describe('stamps the server refuses', () => {
  it('re-stamps and pushes again, never the same stamp', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    const future = formatHlc({
      physical: Date.now() + 3 * 86_400_000,
      counter: 0,
      node: a.ctx.deviceId,
    });
    const row = (await a.db.habit.get(habit.id)) as Habit;
    await a.db.habit.put({
      ...row,
      updated_hlc: future,
      field_hlc: { ...row.field_hlc, name: future },
    });
    await sync(a);
    const stored = server.get('habit', habit.id);
    expect(stored).toBeDefined();
    expect(stored?.updated_hlc).not.toBe(future);
    expect((stored?.field_hlc as Record<string, string>).name).not.toBe(future);
    expect(await a.db.outbox.count()).toBe(0);
    expect(await a.db.quarantine.count()).toBe(0);
    // The first request was refused; the second carried new stamps and went through.
    expect(server.pushes.filter((p) => p.table === 'habit')).toHaveLength(2);
  });
});

describe('append-only pushes', () => {
  it('the same activity source on two devices counts once: the second copy is dropped locally', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const event = (d: Device) =>
      appendRecord(d.db, d.ctx, 'activity_event', () =>
        createAppendOnly<ActivityEvent>(d.ctx, {
          kind: 'task_completed',
          local_date: TODAY,
          ref_id: 'task-1',
        }),
      );
    const first = await event(a);
    const second = await event(b);
    await sync(a, b, a);
    expect(server.rows('activity_event').map((r) => r.id)).toEqual([first.id]);
    // Nothing was set aside, and B's duplicate is gone: both devices hold the one event.
    expect(await b.db.quarantine.count()).toBe(0);
    expect(await b.db.outbox.count()).toBe(0);
    expect(await b.db.activity_event.get(second.id)).toBeUndefined();
    for (const d of [a, b]) {
      expect((await d.db.activity_event.toArray()).map((r) => r.id)).toEqual([first.id]);
    }
  });
});

describe('append-only pushes: what the server says to drop', () => {
  it('drops only ids that were in the batch just sent', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const event = (ref: string) =>
      appendRecord(a.db, a.ctx, 'activity_event', () =>
        createAppendOnly<ActivityEvent>(a.ctx, {
          kind: 'task_completed',
          local_date: TODAY,
          ref_id: ref,
        }),
      );
    const kept = await event('task-1');
    await sync(a);
    const next = await event('task-2');
    const push = a.remote.push.bind(a.remote);
    a.remote.push = async (table, rows) => {
      await push(table, rows);
      return { dropped: [kept.id] };
    };
    // No pull: a wrongly dropped row would not come straight back from the server.
    await a.engine.syncNow({ pull: false });
    expect(a.remote.pullCalls).toBe(1);
    expect(await a.db.activity_event.get(kept.id)).toBeDefined();
    expect(await a.db.activity_event.get(next.id)).toBeDefined();
  });
});

describe('a pass that is blocked', () => {
  async function blockedDevice() {
    const server = new FakeServer();
    server.nowMs = Date.now() - 3 * 86_400_000;
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    return { server, a };
  }

  it('still pulls what the server has, then reports the failure', async () => {
    const { server, a } = await blockedDevice();
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-000000000009'),
      '2026-12-06T10:00:10.000000Z',
    );
    await sync(a);
    expect(await a.db.mood_checkin.count()).toBe(1);
    expect(a.engine.snapshot.failure).toBe('hlc');
    expect(await a.db.outbox.count()).toBeGreaterThan(0);
    expect(await readCursor(a.db)).not.toBeNull();
  });
});

describe('failures', () => {
  it('a pull that failed is still wanted at the next pass', async () => {
    const server = new FakeServer();
    const a = await device(server);
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-00000000000a'),
      '2026-12-06T10:00:10.000000Z',
    );
    server.failNext = { status: 503, times: 1 };
    await a.engine.syncNow({ pull: true });
    expect(a.engine.snapshot.failure).toBe('transient');
    expect(await a.db.mood_checkin.count()).toBe(0);
    await a.engine.syncNow();
    expect(await a.db.mood_checkin.count()).toBe(1);
    expect(a.engine.snapshot.failure).toBeNull();
  });

  it('a refused token is refreshed once and the request retried', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    a.remote.expired = true;
    await sync(a);
    expect(a.remote.refreshes).toBe(1);
    expect(server.rows('habit')).toHaveLength(1);
    expect(a.engine.snapshot.failure).toBeNull();
  });

  it('a session that cannot be refreshed keeps every change and reports it', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    a.remote.expired = true;
    a.remote.refreshResult = 'expired';
    await sync(a);
    expect(a.engine.snapshot.failure).toBe('auth');
    expect(await a.db.outbox.count()).toBe(2);
    expect(server.rows('habit')).toHaveLength(0);
    // Signing back in makes the same outbox go through.
    a.remote.expired = false;
    await sync(a);
    expect(a.engine.snapshot.failure).toBeNull();
    expect(server.rows('habit')).toHaveLength(1);
  });

  it('offline while refreshing is a network failure, not a lost session', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    a.remote.expired = true;
    a.remote.refreshResult = 'network';
    await sync(a);
    expect(a.engine.snapshot.failure).toBe('network');
    expect(await a.db.outbox.count()).toBe(2);
  });

  it('a network failure keeps the outbox, then the next pass delivers it', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    server.failNext = { status: 0, times: 1 };
    await sync(a);
    expect(a.engine.snapshot.failure).toBe('network');
    expect(await a.db.outbox.count()).toBe(2);
    expect((await a.db.outbox.toArray())[0]?.attempts).toBe(1);
    await sync(a);
    expect(a.engine.snapshot.failure).toBeNull();
    expect(await a.db.outbox.count()).toBe(0);
  });

  it('a 503 is retried later, never quarantined', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    server.failNext = { status: 503, times: 1 };
    await sync(a);
    expect(a.engine.snapshot.failure).toBe('transient');
    expect(await a.db.quarantine.count()).toBe(0);
    expect(await a.db.outbox.count()).toBe(2);
  });

  it('does not push under another account', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await createHabit(a.db, a.ctx, input, TODAY);
    a.remote.user = OTHER;
    await sync(a);
    expect(a.engine.snapshot.failure).toBe('account');
    expect(server.pushes).toHaveLength(0);
    expect(await a.db.outbox.count()).toBe(2);
  });

  it('rows of another account are never stored', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const row = {
      id: '0190dddd-0000-7000-8000-000000000001',
      user_id: OTHER,
      created_hlc: formatHlc({ physical: Date.now(), counter: 0, node: 'x' }),
      updated_hlc: formatHlc({ physical: Date.now(), counter: 0, node: 'x' }),
      device_id: 'x',
      deleted_at: null,
      local_date: TODAY,
      mood: 3,
      energy: null,
    };
    // A server bug that returned it: the engine's own filter has to hold.
    const real = server.pull.bind(server);
    server.pull = (user, after, limit) => {
      const page = real(user, after, limit);
      page.rows.push({ table: 'mood_checkin', ts: '2026-12-06T10:59:00.000000Z', row });
      return page;
    };
    await sync(a);
    expect(await a.db.mood_checkin.count()).toBe(0);
  });
});

describe('the pull cursor', () => {
  it('reads a row that committed after a later-stamped one was already pulled', async () => {
    const server = new FakeServer();
    const a = await device(server);
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-000000000001'),
      '2026-12-06T10:00:10.000000Z',
    );
    await sync(a);
    expect(await a.db.mood_checkin.count()).toBe(1);
    // Its transaction began earlier (smaller stamp) but committed just now.
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-000000000002'),
      '2026-12-06T10:00:05.000000Z',
    );
    await sync(a);
    expect(await a.db.mood_checkin.count()).toBe(2);
  });

  it('starts each pull inside the overlap, not from the beginning', async () => {
    const server = new FakeServer();
    const a = await device(server);
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-000000000001'),
      '2026-12-06T10:00:10.000000Z',
    );
    await sync(a);
    await sync(a);
    expect(server.pulls[0]?.ts).toBe('1970-01-01T00:00:00.000000Z');
    expect(server.pulls[server.pulls.length - 1]?.ts).toBe('2026-12-06T09:58:10.000000Z');
  });

  it('merging a row twice changes nothing', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await sync(a);
    const before = await a.db.habit.get(habit.id);
    await sync(a);
    await sync(a);
    expect(await a.db.habit.get(habit.id)).toEqual(before);
  });

  it('stores a row stamped beyond the tolerated drift without failing the pull', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const far = formatHlc({ physical: Date.now() + 10 * 86_400_000, counter: 0, node: 'x' });
    server.put(
      'mood_checkin',
      { ...moodRow('0190eeee-0000-7000-8000-000000000003'), created_hlc: far, updated_hlc: far },
      '2026-12-06T10:00:20.000000Z',
    );
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-000000000004'),
      '2026-12-06T10:00:21.000000Z',
    );
    await sync(a);
    expect(a.engine.snapshot.failure).toBeNull();
    expect(await a.db.mood_checkin.count()).toBe(2);
    // The far stamp must not drag this device's clock forward.
    expect(a.ctx.clock.state.physical).toBeLessThan(Date.now() + 86_400_000);
  });
});

describe('tombstones', () => {
  const DAY = 86_400_000;
  const deletedHabit = async (server: FakeServer, a: Device) => {
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await setCheckin(a.db, a.ctx, habit.id, TODAY, true, TODAY);
    await deleteHabit(a.db, a.ctx, habit.id);
    await sync(a);
    expect(server.rows('habit')).toHaveLength(1);
    return habit;
  };

  it('purges 30 days after the server saw it, even when the account sat idle: server time moves on, nothing else does', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await deletedHabit(server, a);
    expect(await a.db.habit.count()).toBe(1);
    server.baseMs += 29 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(1);
    server.baseMs += 2 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    expect(await a.db.checkin.count()).toBe(0);
    expect(await a.db.habit_schedule.count()).toBe(0);
  });

  it('a phone clock 90 days ahead purges nothing the server has not aged', async () => {
    const server = new FakeServer();
    const a = await device(server, USER, Date.now, () => Date.now() + 90 * DAY);
    await deletedHabit(server, a);
    await sync(a);
    expect(await a.db.habit.count()).toBe(1);
    expect(await a.db.checkin.count()).toBe(1);
  });

  it('a phone clock 90 days behind still purges on server time', async () => {
    const server = new FakeServer();
    const a = await device(server, USER, Date.now, () => Date.now() - 90 * DAY);
    await deletedHabit(server, a);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
  });

  it('keeps a habit that was restored on another device, with its check-ins and schedules', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const habit = await deletedHabit(server, a);
    await sync(b);
    expect(((await b.db.habit.get(habit.id)) as Habit).deleted_at).not.toBeNull();
    const { restoreHabit } = await import('../db');
    await restoreHabit(a.db, a.ctx, habit.id);
    await sync(a, b);
    expect(((await b.db.habit.get(habit.id)) as Habit).deleted_at).toBeNull();
    // The tombstone b saw is long past its 30 days on the server's clock; the row is live again.
    server.baseMs += 40 * DAY;
    await sync(b);
    expect(await b.db.habit.get(habit.id)).toBeDefined();
    expect(await b.db.checkin.count()).toBe(1);
    expect(await b.db.habit_schedule.count()).toBe(1);
  });

  it('tells every tab when it purged, so Recently deleted drops the row', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await deletedHabit(server, a);
    const rev = async () => (await a.db.meta.get('pull_rev'))?.value;
    const before = await rev();
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    expect(await rev()).not.toBe(before);
  });

  it('does not bring back a tombstone past its cutoff that the overlap re-sends', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await deletedHabit(server, a);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    // The server has not purged yet, so every pull re-sends it.
    expect(server.rows('habit')).toHaveLength(1);
    const meta = async () => ({
      seen: (await a.db.meta.get('tombstone_seen'))?.value,
      rev: (await a.db.meta.get('pull_rev'))?.value,
    });
    const before = await meta();
    await sync(a);
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    expect(await a.db.checkin.count()).toBe(0);
    expect(await a.db.habit_schedule.count()).toBe(0);
    expect(await meta()).toEqual(before);
  });

  it('a new device never keeps the check-ins and schedules of a habit already past its 30 days', async () => {
    const server = new FakeServer();
    const a = await device(server);
    await deletedHabit(server, a);
    server.baseMs += 31 * DAY;
    const b = await device(server);
    await sync(b);
    expect(await b.db.habit.count()).toBe(0);
    expect(await b.db.checkin.count()).toBe(0);
    expect(await b.db.habit_schedule.count()).toBe(0);
  });

  it('drops children stored from an earlier page when the tombstone arrives past its cutoff', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const habit = await deletedHabit(server, a);
    const b = await device(server);
    const pulled = (table: 'checkin' | 'habit_schedule' | 'habit') =>
      server.rows(table).map((row) => ({
        table,
        row: row as unknown as Record<string, unknown>,
        ts: '2026-12-01T10:00:00.000000Z',
      }));
    const { applyPulled } = await import('../db');
    await applyPulled(b.db, b.ctx, [...pulled('checkin'), ...pulled('habit_schedule')]);
    expect(await b.db.checkin.count()).toBe(1);
    expect(await b.db.habit_schedule.count()).toBe(1);
    await applyPulled(b.db, b.ctx, pulled('habit'), '2026-12-05T00:00:00.000Z');
    expect(await b.db.habit.get(habit.id)).toBeUndefined();
    expect(await b.db.checkin.count()).toBe(0);
    expect(await b.db.habit_schedule.count()).toBe(0);
  });

  // Children are older than the tombstone, and behind every device's pull cursor.
  const ageChildren = (server: FakeServer) => {
    for (const table of ['checkin', 'habit_schedule'] as const)
      for (const row of server.rows(table)) server.put(table, row, '2026-12-06T08:00:00.000000Z');
  };

  it('a restore after a purge elsewhere brings the habit back whole, before the server job runs', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const habit = await deletedHabit(server, a);
    ageChildren(server);
    await sync(b);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    // B has not pulled since: its Restore is still on screen ("Last day").
    const { restoreHabit } = await import('../db');
    await restoreHabit(b.db, b.ctx, habit.id);
    await sync(b, a);
    expect(((await a.db.habit.get(habit.id)) as Habit).deleted_at).toBeNull();
    expect(await a.db.checkin.count()).toBe(1);
    expect(await a.db.habit_schedule.count()).toBe(1);
    expect(await b.db.checkin.count()).toBe(1);
  });

  it('a restore after the server job has run rebuilds the habit with its children', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const habit = await deletedHabit(server, a);
    ageChildren(server);
    await sync(b);
    server.baseMs += 31 * DAY;
    await sync(a);
    server.purgeHabit(habit.id);
    expect(server.rows('habit')).toHaveLength(0);
    const { restoreHabit } = await import('../db');
    await restoreHabit(b.db, b.ctx, habit.id);
    await sync(b, a);
    expect(server.rows('checkin')).toHaveLength(1);
    expect(server.rows('habit_schedule')).toHaveLength(1);
    expect(((await a.db.habit.get(habit.id)) as Habit).deleted_at).toBeNull();
    expect(await a.db.checkin.count()).toBe(1);
    expect(await a.db.habit_schedule.count()).toBe(1);
    expect(await b.db.checkin.count()).toBe(1);
  });

  it('a restore made while the tombstone was young, pushed after the server job ran, brings every copy back whole', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const habit = await deletedHabit(server, a);
    ageChildren(server);
    await sync(b);
    // B restores while the tombstone is young, then sits offline.
    const { restoreHabit } = await import('../db');
    await restoreHabit(b.db, b.ctx, habit.id);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    server.purgeHabit(habit.id);
    // Its push reaches the server only now: the habit arrives as an insert, with its children.
    await sync(b, a);
    expect(server.rows('habit')).toHaveLength(1);
    expect(server.rows('checkin')).toHaveLength(1);
    expect(server.rows('habit_schedule')).toHaveLength(1);
    expect(((await a.db.habit.get(habit.id)) as Habit).deleted_at).toBeNull();
    expect(await a.db.checkin.count()).toBe(1);
    expect(await a.db.habit_schedule.count()).toBe(1);
    expect(await b.db.checkin.count()).toBe(1);
  });

  it('children re-sent for a purged habit do not churn pull_rev while the account sits idle', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const habit = await deletedHabit(server, a);
    server.baseMs += 31 * DAY;
    await sync(a);
    const [checkin] = server.rows('checkin');
    server.put(
      'checkin',
      { ...checkin!, id: '0190eeee-0000-7000-8000-0000000000fe', habit_id: habit.id },
      new Date(server.baseMs + 5_000).toISOString().replace('Z', '000Z'),
    );
    await sync(a);
    await sync(a);
    const rev = (await a.db.meta.get('pull_rev'))?.value;
    for (let i = 0; i < 3; i++) {
      await sync(a);
      // Stored for a moment, then swept in the same pass: no orphan is left behind.
      expect(await a.db.checkin.count()).toBe(0);
    }
    expect((await a.db.meta.get('pull_rev'))?.value).toBe(rev);
  });

  it('a child of a restored habit on an earlier page than the habit survives, though the overlap never sends it again', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const b = await device(server);
    const habit = await deletedHabit(server, a);
    ageChildren(server);
    await sync(b);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    const { restoreHabit, applyPulled } = await import('../db');
    await restoreHabit(b.db, b.ctx, habit.id);
    await sync(b);
    const rows = (table: 'checkin' | 'habit_schedule' | 'habit') =>
      server.rows(table).map((r) => {
        const { ts, ...row } = r as typeof r & { ts: string };
        return { table, row: row as Record<string, unknown>, ts };
      });
    const cutoff = '2026-12-05T00:00:00.000Z';
    // Page 1 holds the children, page 2 the habit, and the pull ends far past the restore: nothing
    // re-sends the children.
    const revBefore = (await a.db.meta.get('pull_rev'))?.value;
    await applyPulled(a.db, a.ctx, [...rows('checkin'), ...rows('habit_schedule')], cutoff);
    expect(await a.db.checkin.count()).toBe(1);
    // An orphan is never visible, so it does not make the tabs reload.
    expect((await a.db.meta.get('pull_rev'))?.value).toBe(revBefore);
    await applyPulled(a.db, a.ctx, rows('habit'), cutoff);
    expect(await a.db.habit.count()).toBe(1);
    const { purgeTombstones } = await import('../db');
    await purgeTombstones(a.db, new Date(server.baseMs + DAY));
    expect(await a.db.checkin.count()).toBe(1);
    expect(await a.db.habit_schedule.count()).toBe(1);
  });

  it('a child newer than its tombstone, arriving on a later pull, does not outlive the purged habit', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const habit = await deletedHabit(server, a);
    server.baseMs += 31 * DAY;
    await sync(a);
    expect(await a.db.habit.count()).toBe(0);
    const [checkin] = server.rows('checkin');
    server.put(
      'checkin',
      { ...checkin!, id: '0190eeee-0000-7000-8000-0000000000ff', habit_id: habit.id },
      new Date(server.baseMs + 5_000).toISOString().replace('Z', '000Z'),
    );
    // The first pull still carries the tombstone with it; the second has only the child.
    await sync(a);
    await sync(a);
    expect(a.engine.snapshot.failure).toBeNull();
    expect(await a.db.checkin.count()).toBe(0);
    expect(await a.db.habit_schedule.count()).toBe(0);
  });

  it('a pass that only pushes does not purge, even when the device clock has jumped ahead', async () => {
    const server = new FakeServer();
    let skew = 0;
    const a = await device(server, USER, Date.now, () => Date.now() + skew);
    const habit = await deletedHabit(server, a);
    // The offset from the last pull is stale now: with the gate gone, 31 days of skew would purge.
    skew = 31 * DAY;
    await createHabit(a.db, a.ctx, { ...input, name: 'Other' }, TODAY);
    await a.engine.syncNow({ pull: false });
    expect(await a.db.habit.get(habit.id)).toBeDefined();
    expect(await a.db.checkin.count()).toBe(1);
  });

  it('keeps a tombstone whose delete has not been sent yet', async () => {
    const server = new FakeServer();
    const a = await device(server);
    const { habit } = await createHabit(a.db, a.ctx, input, TODAY);
    await sync(a);
    await deleteHabit(a.db, a.ctx, habit.id);
    const { purgeTombstones } = await import('../db');
    expect(await purgeTombstones(a.db, new Date(Date.now() + 40 * 86_400_000))).toBe(0);
  });
});

describe('tabs', () => {
  it('only the tab holding the lock syncs, and another takes over when it stops', async () => {
    const server = new FakeServer();
    const locks = new FakeLocks();
    const db = createDb(`sync-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const remoteA = new FakeRemote(server, USER);
    const remoteB = new FakeRemote(server, USER);
    const mk = (remote: FakeRemote) => {
      const e = new SyncEngine({
        db,
        ctx,
        remote,
        locks: locks as unknown as LockManager,
        channel: null,
        pollMs: 60_000,
        online: () => true,
      });
      engines.push(e);
      return e;
    };
    const a = mk(remoteA);
    const b = mk(remoteB);
    await createHabit(db, ctx, input, TODAY);
    a.start();
    await new Promise((r) => setTimeout(r, 20));
    b.start();
    await waitFor(() => server.rows('habit').length === 1);
    // Only the leader sent it: one request for the one record, none through the waiting tab.
    expect(server.pushes.filter((p) => p.table === 'habit')).toHaveLength(1);
    expect(remoteA.pushCalls).toBeGreaterThan(0);
    expect(remoteB.pushCalls + remoteB.pullCalls).toBe(0);
    expect(locks.holders).toBe(1);
    expect(locks.waiting).toBe(1);

    await a.stop();
    await createHabit(db, ctx, { ...input, name: 'Second' }, TODAY);
    await waitFor(() => server.rows('habit').length === 2);
    expect(locks.waiting).toBe(0);
  });
});

describe('retries respect the backoff', () => {
  it('writes during an outage do not retry faster than the backoff', async () => {
    const server = new FakeServer();
    server.failNext = { status: 503, times: 1000 };
    const a = await device(server);
    a.engine.start();
    await waitFor(() => a.engine.snapshot.failure === 'transient');
    const calls = () => a.remote.pushCalls + a.remote.pullCalls;
    const before = calls();
    for (let i = 0; i < 5; i++) {
      await createHabit(a.db, a.ctx, { ...input, name: `H${i}` }, TODAY);
      await new Promise((r) => setTimeout(r, 40));
    }
    await new Promise((r) => setTimeout(r, 300));
    // The first retry is a second or more away (2 s base, 20% jitter); nothing may sneak in earlier.
    expect(calls()).toBe(before);
    expect(await a.db.outbox.count()).toBeGreaterThan(0);
  });
});

describe('a reset of the backoff is not lost to the pass it lands in', () => {
  const unavailable = () => new RemoteError({ status: 503, code: '503', message: 'unavailable' });

  async function failingFirstPull() {
    const server = new FakeServer();
    const a = await device(server);
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => (release = r));
    const real = a.remote.pull.bind(a.remote);
    a.remote.pull = async (after, limit) => {
      if (a.remote.pullCalls === 0) {
        a.remote.pullCalls += 1;
        await held;
        throw unavailable();
      }
      return real(after, limit);
    };
    a.engine.start();
    await waitFor(() => a.remote.pullCalls === 1);
    return { a, release };
  }

  it('a reset while a pass is failing gives an immediate retry, not a backoff', async () => {
    const { a, release } = await failingFirstPull();
    a.engine.poke({ pull: true, resetBackoff: true });
    release();
    // The backoff is 2 s or more: a retry inside half a second is the reset's.
    await new Promise((r) => setTimeout(r, 500));
    expect(a.remote.pullCalls).toBeGreaterThanOrEqual(2);
    await waitFor(
      () => a.engine.snapshot.failure === null && a.engine.snapshot.lastSyncedAt !== null,
    );
  });

  it('without the reset the same failure backs off', async () => {
    const { a, release } = await failingFirstPull();
    release();
    await waitFor(() => a.engine.snapshot.failure === 'transient');
    await new Promise((r) => setTimeout(r, 300));
    expect(a.remote.pullCalls).toBe(1);
  });

  it('the open poke bypasses a backoff already running', async () => {
    const server = new FakeServer();
    server.failNext = { status: 503, times: 1 };
    const a = await device(server);
    a.engine.start();
    await waitFor(() => a.engine.snapshot.failure === 'transient');
    const before = a.remote.pullCalls + a.remote.pushCalls;
    (a.engine as unknown as { heard(m: unknown): void }).heard({ kind: 'poke', reason: 'open' });
    await new Promise((r) => setTimeout(r, 500));
    expect(a.remote.pullCalls + a.remote.pushCalls).toBeGreaterThan(before);
    await waitFor(() => a.engine.snapshot.failure === null);
  });
});

describe('how often the leader pulls', () => {
  const POLL = 111_000;
  const HIDDEN = 777_000;
  const stubDocument = (state: string) =>
    vi.stubGlobal('document', {
      visibilityState: state,
      addEventListener() {},
      removeEventListener() {},
    });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function leader(now?: () => number) {
    const server = new FakeServer();
    const db = createDb(`sync-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const engine = new SyncEngine({
      db,
      ctx,
      remote: new FakeRemote(server, USER),
      locks: null,
      channel: null,
      pollMs: POLL,
      hiddenPollMs: HIDDEN,
      online: () => true,
      now,
    });
    engines.push(engine);
    return engine;
  }
  const timers = () => {
    const delays: number[] = [];
    const real = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
      if (ms !== undefined && ms >= 100_000) delays.push(ms);
      return real(fn, ms);
    }) as typeof setTimeout);
    return delays;
  };
  type Inside = { heard(m: unknown): void; pollEvery(): number };

  it('waits the slow interval while every tab is hidden', async () => {
    stubDocument('hidden');
    const delays = timers();
    const engine = await leader();
    engine.start();
    await waitFor(() => engine.snapshot.lastSyncedAt !== null && delays.length > 0);
    expect(delays).toEqual([HIDDEN]);
  });

  it('uses the fast interval while a waiting tab is on screen, and the slow one again when it hides', async () => {
    stubDocument('hidden');
    const delays = timers();
    const engine = await leader();
    engine.start();
    await waitFor(() => delays.length > 0);
    const inside = engine as unknown as Inside;
    expect(inside.pollEvery()).toBe(HIDDEN);
    inside.heard({ kind: 'vis', tab: 'other', visible: true });
    expect(inside.pollEvery()).toBe(POLL);
    inside.heard({ kind: 'poke', reason: 'visible' });
    await waitFor(() => delays.includes(POLL));
    inside.heard({ kind: 'vis', tab: 'other', visible: false });
    expect(inside.pollEvery()).toBe(HIDDEN);
  });

  it('stops counting a visible tab it has not heard from for three polls', async () => {
    stubDocument('hidden');
    let clock = Date.now();
    const engine = await leader(() => clock);
    engine.start();
    await waitFor(() => engine.snapshot.lastSyncedAt !== null);
    const inside = engine as unknown as Inside;
    inside.heard({ kind: 'vis', tab: 'gone', visible: true });
    expect(inside.pollEvery()).toBe(POLL);
    clock += 3 * POLL - 1;
    expect(inside.pollEvery()).toBe(POLL);
    clock += 2;
    expect(inside.pollEvery()).toBe(HIDDEN);
    // Heard again, it counts again.
    inside.heard({ kind: 'vis', tab: 'gone', visible: true });
    expect(inside.pollEvery()).toBe(POLL);
  });

  it('accepts a bare snapshot from a tab on another build', async () => {
    const engine = await leader();
    const seen: unknown[] = [];
    engine.subscribe((s) => seen.push(s));
    (engine as unknown as Inside).heard({
      running: true,
      lastSyncedAt: null,
      failure: null,
      quarantined: 0,
      retryAt: null,
    });
    expect(engine.snapshot.running).toBe(true);
  });
});

describe('tabs over a channel', () => {
  class FakeChannel {
    static all: FakeChannel[] = [];
    onmessage: ((e: { data: unknown }) => void) | null = null;
    constructor(readonly name: string) {
      FakeChannel.all.push(this);
    }
    postMessage(data: unknown) {
      for (const other of FakeChannel.all)
        if (other !== this && other.name === this.name)
          setTimeout(() => other.onmessage?.({ data: structuredClone(data) }), 0);
    }
    close() {
      FakeChannel.all = FakeChannel.all.filter((c) => c !== this);
    }
  }
  type Peers = { peers: Map<string, { visible: boolean; at: number }>; channel: FakeChannel };

  afterEach(() => {
    vi.unstubAllGlobals();
    FakeChannel.all = [];
  });

  describe('the follower heartbeat', () => {
    beforeEach(() => vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] }));
    afterEach(() => vi.useRealTimers());
    const never = { request: () => new Promise<void>(() => {}) };
    // A follower with its own channel and its own document: what it sent is returned.
    const follower = async (state: string) => {
      vi.stubGlobal('document', {
        visibilityState: state,
        addEventListener() {},
        removeEventListener() {},
      });
      const sent: { kind: string; visible?: boolean }[] = [];
      const db = createDb(`sync-${n++}`);
      dbs.push(db);
      const e = new SyncEngine({
        db,
        ctx: await loadRecordContext(db, USER),
        remote: new FakeRemote(new FakeServer(), USER),
        locks: never as unknown as LockManager,
        channel: () =>
          ({
            postMessage: (m: { kind: string }) => sent.push(m),
            close() {},
          }) as unknown as BroadcastChannel,
        pollMs: 60_000,
        online: () => true,
      });
      engines.push(e);
      e.start();
      sent.length = 0;
      return { e, sent };
    };

    it('a visible waiting tab repeats that it is visible every poll', async () => {
      const { sent } = await follower('visible');
      vi.advanceTimersByTime(3 * 60_000);
      expect(sent.filter((m) => m.kind === 'vis' && m.visible)).toHaveLength(3);
    });

    it('a hidden waiting tab sends no vis message at all', async () => {
      const { sent } = await follower('hidden');
      vi.advanceTimersByTime(5 * 60_000);
      expect(sent.filter((m) => m.kind === 'vis')).toEqual([]);
    });
  });

  it('announce, pagehide and the who round trip reach the leader', async () => {
    const hide: (() => void)[] = [];
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener() {},
      removeEventListener() {},
    });
    vi.stubGlobal('addEventListener', (type: string, fn: () => void) => {
      if (type === 'pagehide') hide.push(fn);
    });
    vi.stubGlobal('removeEventListener', () => {});
    const server = new FakeServer();
    const locks = new FakeLocks();
    const db = createDb(`sync-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const mk = () => {
      const e = new SyncEngine({
        db,
        ctx,
        remote: new FakeRemote(server, USER),
        locks: locks as unknown as LockManager,
        channel: (name) => new FakeChannel(name) as unknown as BroadcastChannel,
        pollMs: 3_600_000,
        hiddenPollMs: 3_600_000,
        online: () => true,
      });
      engines.push(e);
      return e;
    };
    const leader = mk();
    const follower = mk();
    leader.start();
    await waitFor(() => leader.snapshot.lastSyncedAt !== null);
    follower.start();
    const peers = (leader as unknown as Peers).peers;
    // Starting announces: the leader hears a visible tab.
    await waitFor(() => peers.size === 1 && [...peers.values()][0]!.visible);
    // Leaving the page says so.
    for (const fn of hide) fn();
    await waitFor(() => [...peers.values()].every((p) => !p.visible));
    // The leader asking who is there gets the answer again.
    peers.clear();
    (leader as unknown as Peers).channel.postMessage({ kind: 'who' });
    await waitFor(() => peers.size === 1);
  });
});

describe('a waiting tab asks the leader', () => {
  it('coming online in a follower tab makes the leader pull', async () => {
    const server = new FakeServer();
    const locks = new FakeLocks();
    const db = createDb(`sync-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    const mk = (remote: FakeRemote) => {
      const e = new SyncEngine({
        db,
        ctx,
        remote,
        locks: locks as unknown as LockManager,
        pollMs: 3_600_000,
        hiddenPollMs: 3_600_000,
        online: () => true,
      });
      engines.push(e);
      return e;
    };
    const remoteA = new FakeRemote(server, USER);
    const remoteB = new FakeRemote(server, USER);
    const leader = mk(remoteA);
    const follower = mk(remoteB);
    leader.start();
    await waitFor(() => remoteA.pullCalls >= 1);
    follower.start();
    await new Promise((r) => setTimeout(r, 20));
    server.put(
      'mood_checkin',
      moodRow('0190eeee-0000-7000-8000-00000000000b'),
      '2026-12-06T10:00:10.000000Z',
    );
    (follower as unknown as { nudge(reason: string): void }).nudge('online');
    await waitFor(() => remoteA.pullCalls >= 2);
    await waitFor(() => leader.snapshot.running === false);
    expect(await db.mood_checkin.count()).toBe(1);
    expect(remoteB.pullCalls + remoteB.pushCalls).toBe(0);
  });
});

function moodRow(id: string) {
  const stamp = formatHlc({ physical: Date.now(), counter: 0, node: 'x' });
  return {
    id,
    user_id: USER,
    created_hlc: stamp,
    updated_hlc: stamp,
    device_id: 'x',
    deleted_at: null,
    local_date: TODAY,
    mood: 3,
    energy: null,
  };
}

async function waitFor(check: () => boolean, ms = 3000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('timed out');
}

/** Just enough of navigator.locks: exclusive, queued, abortable while waiting. */
class FakeLocks {
  holders = 0;
  waiting = 0;
  private queue: { run: () => void; signal?: AbortSignal; reject: (e: unknown) => void }[] = [];
  private held = false;

  request(_name: string, opts: { signal?: AbortSignal }, cb: () => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      const run = () => {
        this.held = true;
        this.holders = 1;
        this.waiting = this.queue.length;
        cb()
          .then(resolve, reject)
          .finally(() => {
            this.held = false;
            this.holders = 0;
            const next = this.queue.shift();
            this.waiting = this.queue.length;
            next?.run();
          });
      };
      if (!this.held) return run();
      const entry = { run, signal: opts.signal, reject };
      this.queue.push(entry);
      this.waiting = this.queue.length;
      opts.signal?.addEventListener('abort', () => {
        const i = this.queue.indexOf(entry);
        if (i >= 0) {
          this.queue.splice(i, 1);
          this.waiting = this.queue.length;
          reject(new DOMException('aborted', 'AbortError'));
        }
      });
    });
  }
}
