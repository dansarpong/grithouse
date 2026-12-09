import { describe, expect, it } from 'vitest';
import { formatHlc } from './hlc';
import { createSettings } from './settings';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
const DEVICE = '0190bbbb-0000-7000-8000-0000000000bb';

describe('createSettings', () => {
  it('uses the user id as the row id', () => {
    const row = createSettings(USER, DEVICE);
    expect(row.id).toBe(USER);
    expect(row.user_id).toBe(USER);
    expect(row.device_id).toBe(DEVICE);
  });

  it('stamps every field with the minimum HLC so it loses to any real edit', () => {
    const row = createSettings(USER, DEVICE);
    const min = `000000000000-0000-${DEVICE}`;
    expect(row.created_hlc).toBe(min);
    expect(row.updated_hlc).toBe(min);
    expect(Object.keys(row.field_hlc).sort()).toEqual(
      [
        'celebrations',
        'game_intensity',
        'haptics',
        'hub_name',
        'journal_key',
        'prefs',
        'sunday_nudge',
        'sunday_nudge_time',
        'timezone',
        'week_start',
        'xp_experiment_group',
      ].sort(),
    );
    for (const stamp of Object.values(row.field_hlc)) expect(stamp).toBe(min);
    const earliestRealEdit = formatHlc({ physical: 1, counter: 0, node: '0' });
    expect(earliestRealEdit > min).toBe(true);
  });
});
