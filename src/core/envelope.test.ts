import { describe, expect, it } from 'vitest';
import {
  createAppendOnly,
  createRecord,
  isPurgeable,
  PURGE_AFTER_DAYS,
  setDeleted,
  updateRecord,
  type RecordContext,
} from './envelope';
import { HybridLogicalClock } from './hlc';
import type { Checkin, Goal, Habit, UserSettings } from './types';
import { isHlc } from './hlc';
import { isUuid7 } from './uuid7';

function ctx(start = 1_000): { ctx: RecordContext; wall: { t: number } } {
  const wall = { t: start };
  const deviceId = '0190aaaa-0000-7000-8000-000000000001';
  return {
    wall,
    ctx: {
      userId: '0190aaaa-0000-7000-8000-0000000000aa',
      deviceId,
      clock: new HybridLogicalClock(deviceId, () => wall.t),
    },
  };
}

const habitBody = {
  name: 'Workout',
  icon: 'dumbbell',
  color: 'clay',
  kind: 'yes_no' as const,
  unit: null,
  archived: false,
  when_cue: 'After work, 6 pm',
  area_id: null,
  sort_order: 0,
  reminder_time: null,
  reminder_enabled: false,
};

describe('record envelope', () => {
  it('stamps a new record with id, user, device and HLCs', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    expect(isUuid7(h.id)).toBe(true);
    expect(h.user_id).toBe(c.userId);
    expect(h.device_id).toBe(c.deviceId);
    expect(isHlc(h.created_hlc)).toBe(true);
    expect(h.updated_hlc).toBe(h.created_hlc);
    expect(h.deleted_at).toBeNull();
    expect(Object.keys(h.field_hlc).sort()).toEqual(Object.keys(habitBody).sort());
    expect(new Set(Object.values(h.field_hlc))).toEqual(new Set([h.created_hlc]));
  });

  it('append-only records have no field stamps', () => {
    const { ctx: c } = ctx();
    const ck = createAppendOnly<Checkin>(c, {
      habit_id: 'h',
      local_date: '2026-12-06',
      value: 1,
      action: 'add',
    });
    expect('field_hlc' in ck).toBe(false);
    expect(ck.created_hlc).toBe(ck.updated_hlc);
  });

  it('updates only the fields that changed and stamps just those', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    const { record, fields } = updateRecord(c, h, { name: 'Gym', color: 'clay' });
    expect(fields).toEqual(['name']);
    expect(record.field_hlc.name).toBe(record.updated_hlc);
    expect(record.field_hlc.color).toBe(h.created_hlc);
    expect(record.updated_hlc > h.updated_hlc).toBe(true);
    expect(record.created_hlc).toBe(h.created_hlc);
    expect(h.name).toBe('Workout');
  });

  it('a no-op patch returns the same record and no clock tick', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    const before = c.clock.state;
    const { record, fields } = updateRecord(c, h, { name: 'Workout' });
    expect(record).toBe(h);
    expect(fields).toEqual([]);
    expect(c.clock.state).toEqual(before);
  });

  it('refuses to patch envelope fields', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    expect(() => updateRecord(c, h, { id: 'x' } as never)).toThrow(/envelope/);
  });

  it('two edits to different fields keep distinct stamps', () => {
    const { ctx: c, wall } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    wall.t += 10;
    const r1 = updateRecord(c, h, { name: 'Gym' }).record;
    wall.t += 10;
    const r2 = updateRecord(c, r1, { color: 'moss' }).record;
    expect(r2.field_hlc.name! < r2.field_hlc.color!).toBe(true);
    expect(r2.name).toBe('Gym');
    expect(r2.color).toBe('moss');
  });

  it('tombstones and restores', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    const gone = setDeleted(c, h, '2026-12-06T10:00:00.000Z');
    expect(gone.deleted_at).toBe('2026-12-06T10:00:00.000Z');
    expect(gone.updated_hlc > h.updated_hlc).toBe(true);
    expect(gone.field_hlc.deleted_at).toBe(gone.updated_hlc);
    const back = setDeleted(c, gone, null);
    expect(back.deleted_at).toBeNull();
  });

  it('only editable records can be tombstoned', () => {
    const { ctx: c } = ctx();
    const ck = createAppendOnly<Checkin>(c, {
      habit_id: 'h',
      local_date: '2026-12-06',
      value: 1,
      action: 'add',
    });
    // @ts-expect-error append-only records have no field_hlc and can't be deleted
    expect(() => setDeleted(c, ck, '2026-12-06T10:00:00.000Z')).not.toThrow();
  });

  it('stamps only the changed keys of a map column, as dotted field names', () => {
    const { ctx: c, wall } = ctx();
    const s = createRecord<UserSettings>(c, {
      timezone: 'UTC',
      week_start: 1,
      game_intensity: 'subtle',
      xp_experiment_group: null,
      hub_name: null,
      celebrations: true,
      haptics: true,
      sunday_nudge: false,
      sunday_nudge_time: '19:00',
      journal_key: null,
      prefs: { theme: 'light', accent: 'red' },
    });
    wall.t += 10;
    const { record, fields } = updateRecord(
      c,
      s,
      { prefs: { theme: 'dark', accent: 'red', names: { hub: 'Home' } } },
      { maps: ['prefs'] },
    );
    expect(fields.sort()).toEqual(['prefs.names', 'prefs.theme']);
    expect(record.prefs).toEqual({ theme: 'dark', accent: 'red', names: { hub: 'Home' } });
    expect(record.field_hlc['prefs.theme']).toBe(record.updated_hlc);
    expect(record.field_hlc['prefs.accent']).toBeUndefined();
    const dropped = updateRecord(c, record, { prefs: { theme: 'dark' } }, { maps: ['prefs'] });
    expect(dropped.record.prefs.accent).toBeNull();
    expect(dropped.fields.sort()).toEqual(['prefs.accent', 'prefs.names']);
  });

  it('stamps goal weights per key too', () => {
    const { ctx: c } = ctx();
    const g = createRecord<Goal>(c, {
      name: 'Get fit',
      area_id: null,
      type: 'mixed',
      target: 10,
      unit: null,
      starts_on: null,
      ends_on: null,
      status: 'in_progress',
      achieved_on: null,
      weights: { a: 50 },
    });
    const { fields } = updateRecord(c, g, { weights: { a: 50, b: 50 } }, { maps: ['weights'] });
    expect(fields).toEqual(['weights.b']);
  });

  it('purges tombstones after 30 days only', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>(c, habitBody);
    const deleted = '2026-11-01T00:00:00.000Z';
    const gone = setDeleted(c, h, deleted);
    const day = 86_400_000;
    const t0 = new Date(deleted).getTime();
    expect(isPurgeable(h, new Date(t0 + 100 * day))).toBe(false);
    expect(isPurgeable(gone, new Date(t0 + (PURGE_AFTER_DAYS - 1) * day))).toBe(false);
    expect(isPurgeable(gone, new Date(t0 + PURGE_AFTER_DAYS * day))).toBe(true);
  });

  it('uses an injected id generator', () => {
    const { ctx: c } = ctx();
    const h = createRecord<Habit>({ ...c, newId: () => 'fixed' }, habitBody);
    expect(h.id).toBe('fixed');
  });
});
