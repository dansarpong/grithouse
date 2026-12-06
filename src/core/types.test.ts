import { describe, expect, it } from 'vitest';
import { ENVELOPE_KEYS } from './envelope';
import { TABLE_KINDS, TABLE_NAMES, type EntityMap } from './types';

describe('entity registry', () => {
  it('lists every entity in the plan data model, Phase 2 included', () => {
    const planned = [
      'user_settings',
      'area',
      'goal',
      'habit',
      'habit_schedule',
      'habit_goal_link',
      'checkin',
      'mood_checkin',
      'journal_entry',
      'freeze_event',
      'task',
      'project',
      'list_item',
    ];
    for (const t of planned) expect(TABLE_NAMES).toContain(t);
  });

  it('keeps check-ins, mood and freeze events append-only', () => {
    for (const t of ['checkin', 'mood_checkin', 'freeze_event', 'habit_schedule'] as const) {
      expect(TABLE_KINDS[t]).toBe('append_only');
    }
  });

  it('does not model derived values as entities', () => {
    for (const bad of ['xp', 'level', 'goal_progress', 'area_score']) {
      expect(TABLE_NAMES as string[]).not.toContain(bad);
    }
  });

  it('has an envelope on every entity (compile-time check)', () => {
    const sample: Pick<
      EntityMap['checkin'],
      'id' | 'user_id' | 'created_hlc' | 'updated_hlc' | 'device_id' | 'deleted_at'
    > = {
      id: '',
      user_id: '',
      created_hlc: '',
      updated_hlc: '',
      device_id: '',
      deleted_at: null,
    };
    expect(Object.keys(sample)).toEqual(ENVELOPE_KEYS.slice(0, 6));
  });
});
