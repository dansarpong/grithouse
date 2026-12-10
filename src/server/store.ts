import type { WeekRule } from '../core/habits';
import { weekRuleOf } from '../core/prefs';
import type { IsoWeekday } from '../core/types';
import type { SweepStore } from './sweep';

/** PostgREST with the service role: reads what a sweep needs, claims reminders and drops dead subscriptions. */
export function postgrestStore(
  url: string,
  serviceKey: string,
  fetcher: typeof fetch = fetch,
): SweepStore {
  const base = `${url.replace(/\/$/, '')}/rest/v1`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` };
  const list = (ids: string[]) => `in.(${ids.join(',')})`;

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetcher(`${base}/${path}`, {
      ...init,
      headers: { ...headers, 'Content-Type': 'application/json', ...init.headers },
    });
    if (!res.ok) throw new Error(`${path.split('?')[0]} answered ${res.status}`);
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  }
  // PostgREST caps a response at its configured rows; ask for pages until one is short.
  async function all<T>(path: string): Promise<T[]> {
    const out: T[] = [];
    for (let from = 0; ; from += 1000) {
      const page = await call<T[]>(path, { headers: { Range: `${from}-${from + 999}` } });
      out.push(...page);
      if (page.length < 1000) return out;
    }
  }
  const chunks = <T>(items: T[], n = 100): T[][] =>
    Array.from({ length: Math.ceil(items.length / n) }, (_, i) => items.slice(i * n, i * n + n));
  const gather = async <T>(items: string[], path: (ids: string) => string) =>
    (await Promise.all(chunks(items).map((c) => all<T>(path(list(c)))))).flat();

  return {
    subscriptions: () =>
      all(
        'push_subscription?deleted_at=is.null&select=id,user_id,endpoint,p256dh,auth,timezone&order=id',
      ),
    habits: (userIds) =>
      gather(
        userIds,
        (ids) =>
          `habit?user_id=${ids}&reminder_enabled=is.true&archived=is.false&deleted_at=is.null&reminder_time=not.is.null&select=id,user_id,name,kind,when_cue,reminder_time,reminder_enabled,archived,deleted_at&order=id`,
      ),
    settings: async (userIds) =>
      new Map(
        (
          await gather<{
            id: string;
            sunday_nudge: boolean;
            sunday_nudge_time: string;
            week_start: IsoWeekday;
            prefs: Record<string, unknown> | null;
          }>(
            userIds,
            (ids) =>
              `user_settings?id=${ids}&deleted_at=is.null&select=id,sunday_nudge,sunday_nudge_time,week_start,prefs&order=id`,
          )
        ).map((r) => [
          r.id,
          {
            sunday_nudge: r.sunday_nudge,
            sunday_nudge_time: r.sunday_nudge_time,
            week_start: weekRuleOf(r.week_start, r.prefs) as WeekRule,
          },
        ]),
      ),
    reviewed: (userIds, weeks) =>
      gather(
        userIds,
        (ids) =>
          `activity_event?user_id=${ids}&kind=eq.results_viewed&ref_id=${list(weeks)}&deleted_at=is.null&select=user_id,ref_id&order=id`,
      ),
    schedules: (habitIds) =>
      gather(
        habitIds,
        (ids) =>
          `habit_schedule?habit_id=${ids}&deleted_at=is.null&select=id,habit_id,created_hlc,effective_from,rule,times_per_week,days,quantity_target,deleted_at&order=id`,
      ),
    events: (habitIds, from, to) =>
      gather(
        habitIds,
        (ids) =>
          `checkin?habit_id=${ids}&local_date=gte.${from}&local_date=lte.${to}&deleted_at=is.null&select=id,habit_id,local_date,action,value,created_hlc,deleted_at&order=id`,
      ),
    claim: (row) =>
      call<boolean>('rpc/claim_reminder', {
        method: 'POST',
        body: JSON.stringify({
          p_user: row.user_id,
          p_subscription: row.subscription_id,
          p_kind: row.kind,
          p_ref: row.ref_id,
          p_date: row.local_date,
        }),
      }),
    drop: async (id) => {
      await call('rpc/drop_subscription', { method: 'POST', body: JSON.stringify({ p_id: id }) });
    },
  };
}
