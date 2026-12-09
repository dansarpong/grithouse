import type { MutableEnvelope } from './envelope';
import { minHlc } from './hlc';
import { settingsId, type UserSettings } from './types';

/**
 * The default settings row for an account on a device that has never synced. Every stamp
 * is the minimum HLC, so when this row is pushed it can't overwrite an edit made earlier
 * on another device: any real edit has a higher stamp. Always build the first row with
 * this, never with `createRecord`, which would stamp the defaults "now".
 */
export function createSettings(userId: string, deviceId: string): UserSettings {
  const stamp = minHlc(deviceId);
  const body = {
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
    prefs: {},
  } satisfies Omit<UserSettings, keyof MutableEnvelope>;
  return {
    ...body,
    id: settingsId(userId),
    user_id: userId,
    created_hlc: stamp,
    updated_hlc: stamp,
    device_id: deviceId,
    deleted_at: null,
    field_hlc: Object.fromEntries(Object.keys(body).map((key) => [key, stamp])),
  };
}
