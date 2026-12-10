import { type CheckinEvent } from '../core/habits';
import { targetOn, tickEvents, type AmountEvent, type AmountVersion } from '../core/amount';
import type { HabitKind } from '../core/types';
import {
  SUNDAY_NUDGE_TIME,
  dueReminders,
  eventDays,
  isTimeZone,
  reminderKey,
  windowDates,
  type Reminder,
  type ReminderHabit,
} from '../core/reminders';
import { weekStartOf, type WeekRule } from '../core/habits';
import { isPushServiceUrl, type PushResult, type PushTarget } from '../core/webpush';

/** Live subscriptions a user can have; the rest are ignored. */
export const MAX_SUBSCRIPTIONS_PER_USER = 10;
export const MAX_DROPS_PER_SWEEP = 50;

export interface SubscriptionRow extends PushTarget {
  id: string;
  user_id: string;
  timezone: string;
}

export interface HabitRow extends Omit<ReminderHabit, 'schedules'> {
  user_id: string;
  name: string;
  kind: HabitKind;
  when_cue: string | null;
}

export interface ClaimRow {
  user_id: string;
  subscription_id: string;
  kind: Reminder['kind'];
  ref_id: string;
  local_date: string;
}

/** What a sweep needs from the database; the Worker backs it with PostgREST, tests with memory. */
export interface SweepStore {
  /** Live subscriptions. */
  subscriptions(): Promise<SubscriptionRow[]>;
  /** Habits of these users that have a reminder on and are live. */
  habits(userIds: string[]): Promise<HabitRow[]>;
  /** Each user's settings; a user with no row is absent (nudge off, week starts Monday). */
  settings(
    userIds: string[],
  ): Promise<
    Map<string, { sunday_nudge: boolean; sunday_nudge_time: string; week_start: WeekRule }>
  >;
  /** The `ref_id`s (a week's first day) of the weeks each user already reviewed in Results. */
  reviewed(userIds: string[], weeks: string[]): Promise<{ user_id: string; ref_id: string }[]>;
  schedules(habitIds: string[]): Promise<(AmountVersion & { habit_id: string })[]>;
  /** Check-ins of these habits on or between two dates. */
  events(habitIds: string[], from: string, to: string): Promise<AmountEvent[]>;
  /** Records the reminder as sent; false when it already was (another sweep, or an earlier one). */
  claim(row: ClaimRow): Promise<boolean>;
  /** Removes a subscription the push service reported gone. */
  drop(subscriptionId: string): Promise<void>;
}

export interface Notification {
  /** The JSON the service worker receives. */
  payload: unknown;
  /** Seconds the push service may hold it. */
  ttl: number;
}

/** What to send for a reminder, or null to send nothing and claim nothing. */
export type NotificationFor = (
  reminder: Reminder,
  habit: HabitRow | null,
  subscription: SubscriptionRow,
) => Notification | null;

export interface SweepDeps {
  store: SweepStore;
  send: (target: PushTarget, body: Uint8Array, ttl: number) => Promise<PushResult>;
  notificationFor: NotificationFor;
  log?: (message: string) => void;
}

export interface SweepResult {
  due: number;
  sent: number;
  skipped: number;
  dropped: number;
  failed: number;
}

/** One sweep at `now`. Safe to run twice at once: each reminder is claimed before it is sent. */
export async function sweep(now: Date, deps: SweepDeps): Promise<SweepResult> {
  const { store, send, notificationFor } = deps;
  const result: SweepResult = { due: 0, sent: 0, skipped: 0, dropped: 0, failed: 0 };
  const perUser = new Map<string, number>();
  const subs: SubscriptionRow[] = [];
  const strays: string[] = [];
  // A failed drop never stops the sweep; only a bounded number are made, after the sends.
  const drop = async (id: string) => {
    try {
      await store.drop(id);
      result.dropped += 1;
    } catch (e) {
      deps.log?.(`dropping ${id} failed: ${String(e)}`);
    }
  };
  const dropStrays = async () => {
    for (const id of strays.slice(0, MAX_DROPS_PER_SWEEP)) await drop(id);
  };
  for (const s of await store.subscriptions()) {
    // Only a push service gets a signed token: any other URL is treated as gone.
    if (!isPushServiceUrl(s.endpoint)) {
      deps.log?.(`subscription ${s.id} is not on a push service`);
      strays.push(s.id);
      continue;
    }
    const n = perUser.get(s.user_id) ?? 0;
    if (n >= MAX_SUBSCRIPTIONS_PER_USER) {
      deps.log?.(`subscription ${s.id} is over the limit of ${MAX_SUBSCRIPTIONS_PER_USER}`);
      continue;
    }
    if (!isTimeZone(s.timezone)) {
      deps.log?.(`subscription ${s.id} has an unknown time zone`);
      continue;
    }
    perUser.set(s.user_id, n + 1);
    subs.push(s);
  }
  if (subs.length === 0) {
    await dropStrays();
    return result;
  }
  const users = [...new Set(subs.map((s) => s.user_id))];
  const [habits, settings] = await Promise.all([store.habits(users), store.settings(users)]);

  // Read schedules and check-ins only for habits whose time is inside a window for some device.
  const open = new Set<string>();
  let from = '9999-12-31';
  let to = '0000-01-01';
  for (const s of subs) {
    const [a, b] = eventDays(now, s.timezone);
    from = a < from ? a : from;
    to = b > to ? b : to;
    for (const h of habits)
      if (
        h.user_id === s.user_id &&
        h.reminder_time &&
        windowDates(now, s.timezone, h.reminder_time).length
      )
        open.add(h.id);
  }
  const ids = [...open];
  const [schedules, rawEvents] = ids.length
    ? await Promise.all([store.schedules(ids), store.events(ids, from, to)])
    : [[], []];
  // An amount habit's day is done at its target, not at its first log: read it as ticks.
  const amountIds = new Set(habits.filter((h) => h.kind === 'quantity').map((h) => h.id));
  const events: CheckinEvent[] = tickEvents(
    (id) => amountIds.has(id),
    (id, date) =>
      targetOn(
        schedules.filter((v) => v.habit_id === id),
        date,
      ),
    rawEvents,
  );

  // The weeks whose Sunday nudge could go out now, to skip the ones already reviewed.
  const nudgeWeeks = new Map<string, string[]>();
  const nudgeTime = (userId: string) =>
    settings.get(userId)?.sunday_nudge_time ?? SUNDAY_NUDGE_TIME;
  for (const s of subs) {
    if (settings.get(s.user_id)?.sunday_nudge !== true) continue;
    for (const d of windowDates(now, s.timezone, nudgeTime(s.user_id)))
      nudgeWeeks.set(s.user_id, [
        ...(nudgeWeeks.get(s.user_id) ?? []),
        weekStartOf(d, settings.get(s.user_id)?.week_start ?? 1),
      ]);
  }
  const reviewed = new Set<string>();
  if (nudgeWeeks.size > 0) {
    const weeks = [...new Set([...nudgeWeeks.values()].flat())];
    for (const r of await store.reviewed([...nudgeWeeks.keys()], weeks))
      reviewed.add(`${r.user_id}:${r.ref_id}`);
  }

  for (const s of subs) {
    const mine: ReminderHabit[] = habits
      .filter((h) => h.user_id === s.user_id && open.has(h.id))
      .map((h) => ({ ...h, schedules: schedules.filter((v) => v.habit_id === h.id) }));
    const nudge =
      settings.get(s.user_id)?.sunday_nudge === true &&
      windowDates(now, s.timezone, nudgeTime(s.user_id)).length > 0;
    const due = dueReminders({
      now,
      timeZone: s.timezone,
      habits: mine,
      events,
      sundayNudge: nudge,
      sundayTime: nudgeTime(s.user_id),
      reviewedWeeks: new Set(
        (nudgeWeeks.get(s.user_id) ?? []).filter((w) => reviewed.has(`${s.user_id}:${w}`)),
      ),
      weekStart: settings.get(s.user_id)?.week_start ?? 1,
      subscriptionId: s.id,
    });
    result.due += due.length;
    for (const r of due) {
      const habit = r.kind === 'habit' ? (habits.find((h) => h.id === r.refId) ?? null) : null;
      const note = notificationFor(r, habit, s);
      if (!note) {
        result.skipped += 1;
        continue;
      }
      const claimed = await store.claim({
        user_id: s.user_id,
        subscription_id: s.id,
        kind: r.kind,
        ref_id: r.refId,
        local_date: r.localDate,
      });
      if (!claimed) continue;
      const out = await send(
        s,
        new TextEncoder().encode(JSON.stringify(note.payload)),
        note.ttl,
      ).catch((): PushResult => ({ ok: false, gone: false, status: 0 }));
      if (out.ok) result.sent += 1;
      else if (out.gone) {
        await drop(s.id);
        break;
      } else {
        result.failed += 1;
        deps.log?.(`push for ${reminderKey(s.id, r)} failed: ${out.status}`);
      }
    }
  }
  await dropStrays();
  return result;
}
