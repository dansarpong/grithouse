import { describe, expect, it } from 'vitest';
import type { AmountEvent } from '../core/amount';
import {
  sweep,
  type ClaimRow,
  type HabitRow,
  type NotificationFor,
  type SubscriptionRow,
  type SweepStore,
} from './sweep';

const sub = (id: string, over: Partial<SubscriptionRow> = {}): SubscriptionRow => ({
  id,
  user_id: 'u1',
  endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
  p256dh: 'p',
  auth: 'a',
  timezone: 'Africa/Accra',
  ...over,
});
const habit = (over: Partial<HabitRow> = {}): HabitRow => ({
  id: 'h1',
  user_id: 'u1',
  name: 'Workout',
  kind: 'yes_no',
  when_cue: 'after work',
  reminder_time: '18:00',
  reminder_enabled: true,
  archived: false,
  deleted_at: null,
  ...over,
});

function memory(init: {
  subs: SubscriptionRow[];
  habits?: HabitRow[];
  nudge?: string[];
  nudgeTime?: string;
  reviewed?: string[];
  events?: AmountEvent[];
  schedule?: {
    rule: 'daily' | 'times_per_week';
    times_per_week: number | null;
    quantity_target: number | null;
  };
}) {
  const claimed = new Set<string>();
  const dropped: string[] = [];
  const reads = { schedules: 0, events: 0 };
  const store: SweepStore = {
    subscriptions: async () => init.subs.filter((s) => !dropped.includes(s.id)),
    habits: async () => init.habits ?? [],
    settings: async () =>
      new Map(
        (init.nudge ?? []).map((id) => [
          id,
          {
            sunday_nudge: true,
            sunday_nudge_time: init.nudgeTime ?? '19:00',
            week_start: 1 as const,
          },
        ]),
      ),
    reviewed: async () => (init.reviewed ?? []).map((ref_id) => ({ user_id: 'u1', ref_id })),
    schedules: async (ids) => {
      reads.schedules += 1;
      return ids.map((habit_id) => ({
        habit_id,
        id: 's',
        created_hlc: '000000000001-0000-a',
        effective_from: '2026-01-01',
        rule: 'daily' as 'daily' | 'times_per_week',
        times_per_week: null as number | null,
        quantity_target: null as number | null,
        ...init.schedule,
        days: null,
        deleted_at: null,
      }));
    },
    events: async () => {
      reads.events += 1;
      return init.events ?? [];
    },
    claim: async (r: ClaimRow) => {
      const k = `${r.subscription_id}:${r.kind}:${r.ref_id}:${r.local_date}`;
      if (claimed.has(k)) return false;
      claimed.add(k);
      return true;
    },
    drop: async (id) => void dropped.push(id),
  };
  return { store, claimed, dropped, reads };
}
const text: NotificationFor = (r) => ({ payload: { kind: r.kind }, ttl: 600 });
const ok = async () => ({ ok: true as const });

describe('sweep', () => {
  it('drops a subscription whose endpoint is not a push service and sends it nothing', async () => {
    const m = memory({
      subs: [
        sub('d1', { endpoint: 'https://169.254.169.254/latest' }),
        sub('d2', { endpoint: 'https://fcm.googleapis.com.evil.test/x' }),
        sub('d3'),
      ],
      habits: [habit()],
    });
    const urls: string[] = [];
    const out = await sweep(new Date('2026-12-09T18:00:00Z'), {
      store: m.store,
      notificationFor: text,
      send: async (t) => (urls.push(t.endpoint), { ok: true as const }),
    });
    expect(urls).toEqual(['https://fcm.googleapis.com/fcm/send/d3']);
    expect(m.dropped.sort()).toEqual(['d1', 'd2']);
    expect(out).toMatchObject({ sent: 1, dropped: 2 });
  });

  it('drops at most 50 strays a sweep, after the sends, and a failing drop does not stop it', async () => {
    const strays = Array.from({ length: 60 }, (_, i) =>
      sub(`x${String(i).padStart(2, '0')}`, { endpoint: 'https://evil.test/x' }),
    );
    const m = memory({ subs: [...strays, sub('d1')], habits: [habit()] });
    const order: string[] = [];
    const store = {
      ...m.store,
      drop: async (id: string) => {
        order.push(`drop ${id}`);
        if (id === 'x00') throw new Error('23514');
        await m.store.drop(id);
      },
    };
    const out = await sweep(new Date('2026-12-09T18:00:00Z'), {
      store,
      notificationFor: text,
      send: async () => (order.push('send'), { ok: true as const }),
    });
    expect(out.sent).toBe(1);
    expect(out.dropped).toBe(49);
    expect(order.filter((o) => o.startsWith('drop'))).toHaveLength(50);
    expect(order[0]).toBe('send');
  });

  it('serves at most 10 live subscriptions per user', async () => {
    const m = memory({
      subs: Array.from({ length: 12 }, (_, i) => sub(`d${String(i).padStart(2, '0')}`)),
      habits: [habit()],
    });
    const out = await sweep(new Date('2026-12-09T18:00:00Z'), {
      store: m.store,
      notificationFor: text,
      send: ok,
    });
    expect(out.sent).toBe(10);
  });

  it('sends a due reminder once, and a second sweep in the window sends nothing', async () => {
    const m = memory({ subs: [sub('d1')], habits: [habit()] });
    let n = 0;
    const deps = {
      store: m.store,
      notificationFor: text,
      send: async () => (n++, { ok: true as const }),
    };
    expect(await sweep(new Date('2026-12-09T18:00:00Z'), deps)).toMatchObject({ due: 1, sent: 1 });
    expect(await sweep(new Date('2026-12-09T18:01:00Z'), deps)).toMatchObject({ sent: 0 });
    expect(n).toBe(1);
  });

  it('two sweeps at the same moment send once between them', async () => {
    const m = memory({ subs: [sub('d1')], habits: [habit()] });
    let n = 0;
    const deps = {
      store: m.store,
      notificationFor: text,
      send: async () => (n++, { ok: true as const }),
    };
    await Promise.all([
      sweep(new Date('2026-12-09T18:00:00Z'), deps),
      sweep(new Date('2026-12-09T18:00:00Z'), deps),
    ]);
    expect(n).toBe(1);
  });

  it('reads nothing about habits whose time is not open, and does not send a stale reminder', async () => {
    const m = memory({ subs: [sub('d1')], habits: [habit()] });
    const deps = { store: m.store, notificationFor: text, send: ok };
    expect(await sweep(new Date('2026-12-09T17:00:00Z'), deps)).toMatchObject({ due: 0, sent: 0 });
    expect(m.reads).toEqual({ schedules: 0, events: 0 });
    // An outage until 19:30 leaves no catch-up burst.
    expect(await sweep(new Date('2026-12-09T19:30:00Z'), deps)).toMatchObject({ due: 0, sent: 0 });
  });

  it('skips a habit already done that day', async () => {
    const done: AmountEvent = {
      id: 'c',
      habit_id: 'h1',
      local_date: '2026-12-09',
      action: 'add',
      value: 1,
      created_hlc: '000000000002-0000-a',
      deleted_at: null,
    };
    const m = memory({ subs: [sub('d1')], habits: [habit()], events: [done] });
    expect(
      await sweep(new Date('2026-12-09T18:00:00Z'), {
        store: m.store,
        notificationFor: text,
        send: ok,
      }),
    ).toMatchObject({ due: 0, sent: 0 });
  });

  describe('amount habits', () => {
    const entry = (id: string, value: number, date = '2026-12-09'): AmountEvent => ({
      id,
      habit_id: 'h1',
      local_date: date,
      action: 'add',
      value,
      created_hlc: `00000000000${id}-0000-a`,
      deleted_at: null,
    });
    const run = (m: ReturnType<typeof memory>) =>
      sweep(new Date('2026-12-09T18:00:00Z'), {
        store: m.store,
        notificationFor: text,
        send: ok,
      });

    it('still reminds when only part of the amount is logged', async () => {
      const m = memory({
        subs: [sub('d1')],
        habits: [habit({ kind: 'quantity' })],
        schedule: { rule: 'daily', times_per_week: null, quantity_target: 8 },
        events: [entry('1', 3)],
      });
      expect(await run(m)).toMatchObject({ due: 1, sent: 1 });
    });

    it('stops reminding once the amount reaches the target', async () => {
      const m = memory({
        subs: [sub('d1')],
        habits: [habit({ kind: 'quantity' })],
        schedule: { rule: 'daily', times_per_week: null, quantity_target: 8 },
        events: [entry('1', 3), entry('2', 5)],
      });
      expect(await run(m)).toMatchObject({ due: 0, sent: 0 });
    });

    it('counts a week of a times-a-week amount habit by days that reached the target', async () => {
      const part = memory({
        subs: [sub('d1')],
        habits: [habit({ kind: 'quantity' })],
        schedule: { rule: 'times_per_week', times_per_week: 2, quantity_target: 8 },
        events: [entry('1', 1, '2026-12-07'), entry('2', 1, '2026-12-08')],
      });
      expect(await run(part)).toMatchObject({ due: 1 });
      const met = memory({
        subs: [sub('d1')],
        habits: [habit({ kind: 'quantity' })],
        schedule: { rule: 'times_per_week', times_per_week: 2, quantity_target: 8 },
        events: [entry('1', 8, '2026-12-07'), entry('2', 8, '2026-12-08')],
      });
      expect(await run(met)).toMatchObject({ due: 0 });
    });
  });

  it('sends the Sunday nudge to a user who has it on, in their zone', async () => {
    const m = memory({ subs: [sub('d1', { timezone: 'Asia/Tokyo' })], nudge: ['u1'] });
    const deps = { store: m.store, notificationFor: text, send: ok };
    expect(await sweep(new Date('2026-12-06T10:00:00Z'), deps)).toMatchObject({ sent: 1 });
    expect(await sweep(new Date('2026-12-06T10:01:00Z'), deps)).toMatchObject({ sent: 0 });
    const off = memory({ subs: [sub('d1', { timezone: 'Asia/Tokyo' })] });
    expect(
      await sweep(new Date('2026-12-06T10:00:00Z'), { ...deps, store: off.store }),
    ).toMatchObject({ due: 0 });
  });

  it('sends the Sunday nudge at the time the user chose', async () => {
    const m = memory({
      subs: [sub('d1', { timezone: 'Asia/Tokyo' })],
      nudge: ['u1'],
      nudgeTime: '08:30',
    });
    const deps = { store: m.store, notificationFor: text, send: ok };
    expect(await sweep(new Date('2026-12-06T10:00:00Z'), deps)).toMatchObject({ due: 0 });
    expect(await sweep(new Date('2026-12-05T23:30:00Z'), deps)).toMatchObject({ sent: 1 });
  });

  it('skips the Sunday nudge once that week was reviewed', async () => {
    const m = memory({
      subs: [sub('d1', { timezone: 'Asia/Tokyo' })],
      nudge: ['u1'],
      reviewed: ['2026-11-30'],
    });
    const deps = { store: m.store, notificationFor: text, send: ok };
    expect(await sweep(new Date('2026-12-06T10:00:00Z'), deps)).toMatchObject({ due: 0, sent: 0 });
  });

  it('sends to every device of the user, each by its own zone', async () => {
    const m = memory({
      subs: [sub('d1'), sub('d2', { timezone: 'Asia/Kolkata' })],
      habits: [habit()],
    });
    let n = 0;
    const deps = {
      store: m.store,
      notificationFor: text,
      send: async () => (n++, { ok: true as const }),
    };
    await sweep(new Date('2026-12-09T18:00:00Z'), deps);
    expect(n).toBe(1);
    await sweep(new Date('2026-12-09T12:30:00Z'), deps);
    expect(n).toBe(2);
  });

  it('removes a subscription the push service reports gone, and keeps one that failed otherwise', async () => {
    const m = memory({
      subs: [sub('d1'), sub('d2', { user_id: 'u2' })],
      habits: [habit(), habit({ id: 'h2', user_id: 'u2' })],
    });
    const deps = {
      store: m.store,
      notificationFor: text,
      send: async (t: { endpoint: string }) =>
        t.endpoint.endsWith('d1')
          ? { ok: false as const, gone: true as const, status: 410 }
          : { ok: false as const, gone: false as const, status: 500 },
    };
    expect(await sweep(new Date('2026-12-09T18:00:00Z'), deps)).toMatchObject({
      dropped: 1,
      failed: 1,
    });
    expect(m.dropped).toEqual(['d1']);
  });

  it('a send that throws counts as failed and does not stop the sweep', async () => {
    const m = memory({
      subs: [sub('d1')],
      habits: [habit(), habit({ id: 'h2', reminder_time: '18:01' })],
    });
    const deps = {
      store: m.store,
      notificationFor: text,
      send: async () => {
        throw new Error('network');
      },
    };
    expect(await sweep(new Date('2026-12-09T18:02:00Z'), deps)).toMatchObject({
      due: 2,
      failed: 2,
    });
  });

  it('claims nothing while the notification is not designed (null text)', async () => {
    const m = memory({ subs: [sub('d1')], habits: [habit()] });
    const r = await sweep(new Date('2026-12-09T18:00:00Z'), {
      store: m.store,
      notificationFor: () => null,
      send: ok,
    });
    expect(r).toMatchObject({ due: 1, sent: 0, skipped: 1 });
    expect(m.claimed.size).toBe(0);
  });

  it('ignores a subscription with an unknown time zone', async () => {
    const m = memory({ subs: [sub('d1', { timezone: 'Mars/Olympus' })], habits: [habit()] });
    expect(
      await sweep(new Date('2026-12-09T18:00:00Z'), {
        store: m.store,
        notificationFor: text,
        send: ok,
      }),
    ).toMatchObject({ due: 0 });
  });
});
