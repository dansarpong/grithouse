import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { settingsId } from '../core';
import { parsePrefs } from '../core/prefs';
import { createDb, loadRecordContext } from '.';
import { updateSettings } from './game-settings';

const USER = '0190aaaa-0000-7000-8000-0000000000aa';
let n = 0;
const dbs: ReturnType<typeof createDb>[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

describe('updateSettings with prefs', () => {
  it('stamps only the keys that changed and keeps the others', async () => {
    const db = createDb(`prefs-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    await updateSettings(db, ctx, { prefs: { theme: 'dark', accent: 'blue' } });
    const first = (await db.user_settings.get(settingsId(USER)))!;
    await updateSettings(db, ctx, { prefs: { theme: 'light' } });
    const row = (await db.user_settings.get(settingsId(USER)))!;
    expect(row.prefs).toEqual({ theme: 'light', accent: 'blue' });
    expect(row.field_hlc['prefs.theme']! > first.field_hlc['prefs.theme']!).toBe(true);
    expect(row.field_hlc['prefs.accent']).toBe(first.field_hlc['prefs.accent']);
    expect(parsePrefs(row.prefs).theme).toBe('light');
    const queued = await db.outbox.toArray();
    expect(queued.at(-1)!.fields).toEqual(['prefs.theme']);
  });

  it('removes a key by setting it to null, and writes the hub name column', async () => {
    const db = createDb(`prefs-${n++}`);
    dbs.push(db);
    const ctx = await loadRecordContext(db, USER);
    await updateSettings(db, ctx, { prefs: { module_tasks: false }, hub_name: 'Base camp' });
    await updateSettings(db, ctx, { prefs: { module_tasks: null } });
    const row = (await db.user_settings.get(settingsId(USER)))!;
    expect(row.hub_name).toBe('Base camp');
    expect(parsePrefs(row.prefs).tasks).toBe(true);
  });
});
