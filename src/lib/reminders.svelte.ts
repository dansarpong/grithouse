import { liveQuery } from 'dexie';
import type { PushSubscription as SubscriptionRow } from '../core';
import { fromB64Url } from '../core/webpush';
import { updateSettings } from '../db/game-settings';
import {
  DEFAULT_SUNDAY_TIME,
  SERVER_DEVICE,
  cappedSubscriptionIds,
  requeueCapped,
  liveSubscriptions,
  readDeviceFlag,
  readSunday,
  removeSubscription,
  restoreSubscription,
  saveSubscription,
  subscriptionsOfEndpoint,
  touchSubscription,
  writeDeviceFlag,
  type DeviceFlag,
  type SundaySettings,
} from '../db/reminders';
import type { GritDb } from '../db/schema';
import { deviceLabel, isPhone } from './device-label';
import { failureKind, habits, type SetDoneResult } from './habits.svelte';
import { iphoneNote, type DeviceNote, type Env } from './reminder-text';
import { ui } from './ui.svelte';

import { HINT_KEY } from './reminder-hint';

/** The time a habit's reminder gets when its switch is first turned on (#135). */
export const DEFAULT_TIME = '09:00';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';

export function detectEnv(): Env {
  const ua = navigator.userAgent;
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const v = /OS (\d+)[_.](\d+)/.exec(ua);
  return {
    ios,
    standalone:
      (navigator as unknown as { standalone?: boolean }).standalone === true ||
      matchMedia('(display-mode: standalone)').matches,
    iosVersion: ios && v ? [Number(v[1]), Number(v[2])] : null,
    push:
      !!VAPID &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window,
  };
}

/** The service worker once it is active; a worker that never gets there fails the wait instead of hanging every later setup. */
function workerReady(): Promise<ServiceWorkerRegistration> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('no service worker')), 15_000),
    ),
  ]);
}

/** The database's limit of live reminder devices per account. */
const MAX_DEVICES = 10;

class Reminders {
  env = $state<Env>(detectEnv());
  loaded = $state(false);
  flag = $state<DeviceFlag | null>(null);
  permission = $state<NotificationPermission>(
    'Notification' in globalThis ? Notification.permission : 'default',
  );
  subs = $state<SubscriptionRow[]>([]);
  /** The account already has 10 devices: this one's row is set aside until one is removed. */
  capped = $state(false);
  /** This browser's push endpoint, when it has a subscription. */
  endpoint = $state<string | null>(null);
  failed = $state(false);
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  sunday = $state<SundaySettings>({ on: false, time: DEFAULT_SUNDAY_TIME });

  private db: GritDb | null = null;
  private watch: { unsubscribe(): void } | null = null;
  private busy: Promise<void> = Promise.resolve();
  private wired = false;

  iphone = $derived(iphoneNote(this.env));
  /** This device can take part: it has push and isn't an iPhone outside the Home Screen app. */
  canHere = $derived(this.env.push && !this.iphone);
  /** Habits with a reminder on, live and listed. */
  habitsOn = $derived(habits.habits.filter((h) => !h.archived && h.reminder_enabled));
  /** "N on" in More: habits and the Sunday review counted together. */
  onCount = $derived(this.habitsOn.length + (this.sunday.on ? 1 : 0));
  mine = $derived(this.subs.find((s) => s.endpoint === this.endpoint) ?? null);
  others = $derived(this.subs.filter((s) => s.id !== this.mine?.id));
  registered = $derived(this.mine !== null);
  note = $derived.by((): DeviceNote | null => {
    if (this.iphone) return null;
    if (!this.env.push) return 'unsupported';
    const wants = this.flag === 'on' || this.onCount > 0;
    if (wants && this.permission === 'denied') return 'blocked';
    if (wants && this.permission === 'default') return 'default';
    if (this.capped && wants) return 'capped';
    if (this.failed) return 'failed';
    if (wants && this.flag === 'on' && !this.online && !this.registered) return 'offline';
    return null;
  });

  /** Starts watching this account's reminder data (idempotent), and quietly keeps the subscription alive. */
  async use(): Promise<void> {
    const db = await habits.enqueue(async (d) => d);
    if (!db) return;
    if (this.db !== db) {
      this.watch?.unsubscribe();
      this.db = db;
      this.loaded = false;
      const userId = await habits.enqueue(async (_d, ctx) => ctx.userId);
      this.watch = liveQuery(async () => ({
        flag: await readDeviceFlag(db),
        subs: await liveSubscriptions(db),
        capped: await cappedSubscriptionIds(db),
        sunday: await readSunday(db, userId!),
      })).subscribe({
        next: (v) => {
          if (this.db !== db) return;
          this.flag = v.flag;
          const mine = v.subs.filter((s) => v.capped.has(s.id));
          const had = this.subs.length;
          this.subs = v.subs.filter((s) => !v.capped.has(s.id));
          this.capped = mine.length > 0;
          if (this.capped && this.subs.length < MAX_DEVICES && this.subs.length !== had)
            void habits.enqueue((d) => requeueCapped(d), true);
          this.sunday = v.sunday;
          this.loaded = true;
        },
        error: () => {},
      });
      this.wire();
    }
    await this.refresh();
  }

  /** Re-reads the browser's permission and subscription, then repairs this device's row when it wants reminders. */
  async refresh(): Promise<void> {
    if (!this.env.push) return;
    this.permission = Notification.permission;
    const db = this.db;
    if (!db) return;
    const flag = await habits.enqueue((d) => readDeviceFlag(d));
    this.flag = flag ?? null;
    const sub = await this.browserSubscription();
    this.endpoint = sub?.endpoint ?? null;
    if (this.capped && this.subs.length < MAX_DEVICES)
      await habits.enqueue((d) => requeueCapped(d), true);
    if (flag !== 'on' || !this.canHere || this.permission !== 'granted' || !navigator.onLine)
      return;
    if (sub) {
      const rows = (await habits.enqueue((d) => subscriptionsOfEndpoint(d, sub.endpoint))) ?? [];
      if (rows.some((r) => !r.deleted_at)) {
        await this.touch(rows.find((r) => !r.deleted_at)!);
        return;
      }
      // A device removed from another one's list stays off. Only the server's own drop is repaired.
      if (rows.length > 0 && rows.every((r) => r.device_id !== SERVER_DEVICE)) {
        await this.turnOff();
        return;
      }
    }
    await this.subscribe();
  }

  private wire(): void {
    if (this.wired) return;
    this.wired = true;
    const recheck = () => void this.refresh();
    addEventListener('online', () => {
      this.online = true;
      recheck();
    });
    addEventListener('offline', () => (this.online = false));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') recheck();
    });
    if ('permissions' in navigator)
      void navigator.permissions
        .query({ name: 'notifications' })
        .then((p) => p.addEventListener('change', recheck))
        .catch(() => {});
  }

  private async browserSubscription(): Promise<globalThis.PushSubscription | null> {
    try {
      const reg = await workerReady();
      return await reg.pushManager.getSubscription();
    } catch {
      return null;
    }
  }

  private async touch(row: SubscriptionRow): Promise<void> {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const label = deviceLabel(navigator.userAgent, isPhone());
    const patch = { timezone, label, last_seen_on: habits.today };
    if (row.timezone === timezone && row.label === label && row.last_seen_on === habits.today)
      return;
    await habits.enqueue((d, ctx) => touchSubscription(d, ctx, row.id, patch));
  }

  /** Makes the browser subscription and this device's row (one at a time). Sets `failed` when it can't. */
  private subscribe(): Promise<void> {
    const run = this.busy.then(async () => {
      this.failed = false;
      try {
        const reg = await workerReady();
        let sub = await reg.pushManager.getSubscription();
        if (sub) {
          const known = sub.endpoint;
          const rows = (await habits.enqueue((d) => subscriptionsOfEndpoint(d, known))) ?? [];
          // The push service dropped it (the server tombstoned the row): the browser needs a new one.
          if (rows.length > 0 && rows.every((r) => r.deleted_at)) {
            await sub.unsubscribe();
            sub = null;
          }
        }
        sub ??= await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: fromB64Url(VAPID) as BufferSource,
        });
        const json = sub.toJSON();
        const keys = json.keys ?? {};
        if (!json.endpoint || !keys.p256dh || !keys.auth)
          throw new Error('incomplete subscription');
        this.endpoint = json.endpoint;
        const rows =
          (await habits.enqueue((d) => subscriptionsOfEndpoint(d, json.endpoint!))) ?? [];
        const live = rows.find((r) => !r.deleted_at);
        if (live) await this.touch(live);
        else {
          await habits.enqueue(
            (d, ctx) =>
              saveSubscription(d, ctx, {
                endpoint: json.endpoint!,
                p256dh: keys.p256dh!,
                auth: keys.auth!,
                label: deviceLabel(navigator.userAgent, isPhone()),
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                today: habits.today,
              }),
            true,
          );
        }
      } catch {
        this.failed = true;
      }
    });
    this.busy = run;
    return run;
  }

  /**
   * This device asks for reminders (the device switch, a habit's or the Sunday switch, Allow, Try
   * again). The browser's prompt is asked for first, in the same tap. Nothing is shown while it is open.
   */
  async enable(): Promise<void> {
    if (!this.canHere) return;
    const asking = Notification.permission === 'default' ? Notification.requestPermission() : null;
    this.flag = 'on';
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* the hint only saves a cold start's work */
    }
    await habits.enqueue((d) => writeDeviceFlag(d, 'on'));
    if (asking) this.permission = await asking.catch(() => Notification.permission);
    else this.permission = Notification.permission;
    if (this.permission === 'granted') {
      if (!navigator.onLine) return;
      await this.subscribe();
    }
  }

  /** A habit's or the Sunday switch turned on: this device joins unless it was turned off on purpose. */
  wantHere(): Promise<void> {
    return this.flag === 'off' ? Promise.resolve() : this.enable();
  }

  /** The device switch off: the browser subscription and this device's row go; every habit's switch stays. */
  async turnOff(): Promise<void> {
    this.flag = 'off';
    this.failed = false;
    try {
      localStorage.removeItem(HINT_KEY);
    } catch {
      /* nothing to clear */
    }
    await habits.enqueue((d) => writeDeviceFlag(d, 'off'));
    const sub = await this.browserSubscription();
    const endpoint = sub?.endpoint ?? this.endpoint;
    if (endpoint) {
      const rows = (await habits.enqueue((d) => subscriptionsOfEndpoint(d, endpoint))) ?? [];
      for (const r of rows)
        if (!r.deleted_at) await habits.enqueue((d, ctx) => removeSubscription(d, ctx, r.id));
    }
    await sub?.unsubscribe().catch(() => false);
    this.endpoint = null;
  }

  /** Allow and Try again. */
  async retry(): Promise<void> {
    this.failed = false;
    await this.enable();
  }

  /** The habit's reminder switch. */
  async setHabit(id: string, on: boolean, name: string): Promise<SetDoneResult> {
    if (on) void this.wantHere();
    const habit = habits.habits.find((h) => h.id === id);
    const res = await habits.setReminder(id, {
      reminder_enabled: on,
      ...(on && !habit?.reminder_time ? { reminder_time: DEFAULT_TIME } : {}),
    });
    this.report(res, name);
    return res;
  }

  async setTime(id: string, time: string, name: string): Promise<SetDoneResult> {
    const res = await habits.setReminder(id, { reminder_time: time });
    this.report(res, name);
    return res;
  }

  /** The Sunday review switch or time (settings, merged per field). */
  async setSunday(patch: Partial<SundaySettings>): Promise<SetDoneResult> {
    if (patch.on) void this.wantHere();
    const before = this.sunday;
    this.sunday = { ...before, ...patch };
    let failed: SetDoneResult | null = null;
    await habits.enqueue(async (d, ctx) => {
      try {
        await updateSettings(d, ctx, {
          ...(patch.on !== undefined ? { sunday_nudge: patch.on } : {}),
          ...(patch.time !== undefined ? { sunday_nudge_time: patch.time } : {}),
        });
      } catch (e) {
        failed = { ok: false, kind: failureKind(e) };
      }
    });
    if (failed) {
      this.sunday = {
        ...this.sunday,
        ...Object.fromEntries(
          Object.keys(patch).map((k) => [k, before[k as keyof SundaySettings]]),
        ),
      } as SundaySettings;
      this.report(failed, 'Sunday review');
      return failed;
    }
    return { ok: true };
  }

  private report(res: SetDoneResult, name: string): void {
    if (res.ok) {
      if (ui.toast?.error && ui.toast.key === 'reminder') ui.dismissToast();
      return;
    }
    ui.showError(
      `${name}’s reminder wasn’t saved`,
      res.kind === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'That change wasn’t saved on this device. Try again.',
      undefined,
      'reminder',
    );
  }

  /** Removes another device from the list, with Undo. */
  async removeDevice(row: SubscriptionRow): Promise<void> {
    const gone = await habits.enqueue((d, ctx) => removeSubscription(d, ctx, row.id));
    if (!gone) return;
    ui.showToast(`${row.label ?? 'A device'} won’t get reminders`, '', () => {
      void habits.enqueue((d, ctx) => restoreSubscription(d, ctx, row.id));
    });
  }
}

export const reminders = new Reminders();

/** Sign-out: this device's subscription and row go, and the device stays off until it is turned on again. */
export async function leaveDevice(): Promise<void> {
  if (!reminders.env.push) return;
  await reminders.use();
  await reminders.turnOff();
}
