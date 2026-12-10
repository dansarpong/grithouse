import {
  createAppendOnly,
  HlcDriftError,
  MAP_FIELDS,
  maxHlc,
  type MoodCheckin,
  settingsId,
  updateRecord,
  type GameIntensity,
  type GameSwitchEvent,
  type LocalDate,
  type RecordContext,
  type UserSettings,
} from '../core';
import { PREF_KEYS } from '../core/prefs';
import { createSettings } from '../core/settings';
import { LEVEL_SEEN_KEY, latestMood, type DayMood } from './game';
import type { GritDb } from './schema';
import { appendRecord, writeRecord } from './write';

type SettingsPatch = Partial<
  Pick<
    UserSettings,
    | 'game_intensity'
    | 'celebrations'
    | 'haptics'
    | 'sunday_nudge'
    | 'sunday_nudge_time'
    | 'hub_name'
    | 'week_start'
  >
> & {
  /** Preference keys to set (a null value removes one); every other key keeps its own stamp. */
  prefs?: Record<string, unknown>;
};

/** Change settings fields, making the account's one settings row first if this device has none. */
export async function updateSettings(
  db: GritDb,
  ctx: RecordContext,
  patch: SettingsPatch,
): Promise<Record<string, unknown>> {
  return db.transaction('rw', [db.user_settings, db.outbox, db.meta], async () => {
    const row = await db.user_settings.get(settingsId(ctx.userId));
    const saved = await writeRecord(db, ctx, 'user_settings', () => {
      const base = row ?? createSettings(ctx.userId, ctx.deviceId);
      const { prefs, ...fields } = patch;
      const change = updateRecord(
        ctx,
        base,
        prefs ? { ...fields, prefs: { ...base.prefs, ...prefs } } : fields,
        { maps: MAP_FIELDS.user_settings },
      );
      // A dropped week-start list is stamped with the moment it was dropped: the write's own stamp.
      for (const [k, v] of Object.entries(change.record.prefs))
        if (k.startsWith(PREF_KEYS.weekStartsDropped) && isUnstamped(v))
          change.record.prefs[k] = { ...v, at: change.record.updated_hlc };
      return row ? change : { record: change.record, fields: Object.keys(change.record.field_hlc) };
    });
    return saved.prefs;
  });
}

const isUnstamped = (v: unknown): v is { at: string; list: unknown } =>
  typeof v === 'object' && v !== null && (v as { at?: unknown }).at === '';

/** Set the game to Off, Subtle or Full, and record every change with its time. */
export async function setGameIntensity(
  db: GritDb,
  ctx: RecordContext,
  intensity: GameIntensity,
): Promise<void> {
  await db.transaction(
    'rw',
    [db.user_settings, db.game_switch_event, db.outbox, db.meta],
    async () => {
      const row = await db.user_settings.get(settingsId(ctx.userId));
      if (row && !row.deleted_at && row.game_intensity === intensity) return;
      await updateSettings(db, ctx, { game_intensity: intensity });
      await appendRecord(db, ctx, 'game_switch_event', () =>
        createAppendOnly<GameSwitchEvent>(ctx, {
          intensity,
          changed_at: new Date().toISOString(),
        }),
      );
    },
  );
}

/** Append the day's mood and energy. `mood: null` clears the day (the energy is kept in the event). */
export async function setMood(
  db: GritDb,
  ctx: RecordContext,
  date: LocalDate,
  mood: MoodCheckin['mood'],
  energy: MoodCheckin['energy'],
): Promise<DayMood | null> {
  return db.transaction('rw', [db.mood_checkin, db.outbox, db.meta], async () => {
    const existing = await db.mood_checkin.where('local_date').equals(date).toArray();
    const current = latestMood(existing);
    if (current?.mood === mood && current?.energy === energy) return current;
    if (!current && mood === null) return null;
    await appendRecord(db, ctx, 'mood_checkin', () => {
      // An event another device made may carry a later stamp than this clock has seen.
      const latest = existing.reduce<string | null>(
        (top, e) => (top === null ? e.created_hlc : maxHlc(top, e.created_hlc)),
        null,
      );
      if (latest) {
        try {
          ctx.clock.receive(latest);
        } catch (e) {
          if (!(e instanceof HlcDriftError)) throw e;
        }
      }
      return createAppendOnly<MoodCheckin>(ctx, { local_date: date, mood, energy });
    });
    return { mood, energy };
  });
}

export async function readLevelSeen(db: GritDb): Promise<number | null> {
  const v = (await db.meta.get(LEVEL_SEEN_KEY))?.value;
  return typeof v === 'number' ? v : null;
}
