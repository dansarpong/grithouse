import 'fake-indexeddb/auto';
import { createHabit } from './habit-write';
import { logAmount } from './amount-log';
import { afterEach, describe, expect, it } from 'vitest';
import { computeXp } from '../core';
import {
  createDb,
  loadGame,
  loadRecordContext,
  claimLevel,
  clearLevelPending,
  giveBackLevel,
  markLevelSeen,
  markWelcomeSeen,
  setLevelPending,
  setCheckin,
  type HabitInput,
  type XpData,
} from '.';
import { setGameIntensity, setMood, updateSettings } from './game-settings';

const TODAY = '2026-12-06';
const USER = '0190aaaa-0000-7000-8000-0000000000aa';
let n = 0;
const dbs: ReturnType<typeof createDb>[] = [];
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});
async function setup() {
  const db = createDb(`game-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}

const xpOf = (d: XpData) =>
  computeXp({
    ticks: d.ticks,
    schedulesOf: (id) => d.schedules.filter((s) => s.habit_id === id),
    links: d.links,
    moodDates: d.moodDates,
    weekStart: 1,
    today: TODAY,
  });

const habit: HabitInput = {
  name: 'Stretch',
  icon: 'flag',
  color: 'clay',
  when_cue: '',
  schedule: { rule: 'daily', times_per_week: null, days: null },
};

describe('game settings', () => {
  it('are on with no row, and the first write makes the row and queues it whole', async () => {
    const { db, ctx } = await setup();
    expect((await loadGame(db, USER, TODAY)).settings).toEqual({
      game: true,
      full: false,
      celebrations: true,
      haptics: true,
    });
    await updateSettings(db, ctx, { haptics: false });
    expect((await loadGame(db, USER, TODAY)).settings).toEqual({
      game: true,
      full: false,
      celebrations: true,
      haptics: false,
    });
    expect(await db.user_settings.count()).toBe(1);
    const queued = await db.outbox.toArray();
    expect(queued.filter((o) => o.table === 'user_settings')).toHaveLength(1);
  });

  it('record each game change once, and a change to the level it is at writes nothing', async () => {
    const { db, ctx } = await setup();
    await setGameIntensity(db, ctx, 'off');
    await setGameIntensity(db, ctx, 'off');
    expect((await db.game_switch_event.toArray()).map((e) => e.intensity)).toEqual(['off']);
    expect((await loadGame(db, USER, TODAY)).settings.game).toBe(false);
    await setGameIntensity(db, ctx, 'subtle');
    await setGameIntensity(db, ctx, 'full');
    const events = (await db.game_switch_event.toArray()).map((e) => e.intensity).sort();
    expect(events).toEqual(['full', 'off', 'subtle']);
    const s = (await loadGame(db, USER, TODAY)).settings;
    expect(s.game).toBe(true);
    expect(s.full).toBe(true);
  });
});

describe('mood', () => {
  it('keeps the energy across a change and a clear, and counts the day once', async () => {
    const { db, ctx } = await setup();
    expect(await setMood(db, ctx, TODAY, null, null)).toBeNull();
    expect(await db.mood_checkin.count()).toBe(0);
    await setMood(db, ctx, TODAY, 4, null);
    await setMood(db, ctx, TODAY, 4, 3);
    await setMood(db, ctx, TODAY, 5, 3);
    await setMood(db, ctx, TODAY, null, 3);
    // Same value again writes nothing.
    await setMood(db, ctx, TODAY, null, 3);
    expect(await db.mood_checkin.count()).toBe(4);
    const g = await loadGame(db, USER, TODAY);
    expect(g.mood).toEqual({ mood: null, energy: 3 });
    expect(xpOf(g.xp).moods).toBe(1);
    await setMood(db, ctx, TODAY, 2, 3);
    expect((await loadGame(db, USER, TODAY)).mood).toEqual({ mood: 2, energy: 3 });
  });

  it('shows only today, but every day with a mood counts', async () => {
    const { db, ctx } = await setup();
    await setMood(db, ctx, '2026-12-05', 3, null);
    const g = await loadGame(db, USER, TODAY);
    expect(g.mood).toBeNull();
    expect(g.xp.moodDates).toEqual(['2026-12-05']);
  });

  it('wins by stamp, so an event from a clock ahead of this one is the latest', async () => {
    const { db, ctx } = await setup();
    await setMood(db, ctx, TODAY, 2, null);
    const [first] = await db.mood_checkin.toArray();
    // Another device's later event for the same day.
    const stamp = first!.created_hlc.replace(/^[0-9a-f]{12}/, (p) =>
      (parseInt(p, 16) + 5_000).toString(16).padStart(12, '0'),
    );
    await db.mood_checkin.put({
      ...first!,
      id: `${first!.id.slice(0, -2)}ff`,
      created_hlc: stamp,
      mood: 5,
    });
    expect((await loadGame(db, USER, TODAY)).mood?.mood).toBe(5);
    await setMood(db, ctx, TODAY, 1, null);
    expect((await loadGame(db, USER, TODAY)).mood?.mood).toBe(1);
  });
});

describe('xp and welcome', () => {
  it('counts every tick ever added, even undone or after the habit is deleted', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, TODAY);
    await setCheckin(db, ctx, h.id, TODAY, true, TODAY);
    await setCheckin(db, ctx, h.id, TODAY, false, TODAY);
    await db.habit.update(h.id, { deleted_at: '2026-12-06T10:00:00.000Z' });
    const g = await loadGame(db, USER, TODAY);
    expect(g.xp.ticks).toHaveLength(1);
    expect(xpOf(g.xp).ticks).toBe(1);
  });

  it('remembers which gap Welcome back was shown for', async () => {
    const { db } = await setup();
    expect((await loadGame(db, USER, TODAY)).welcomeSeen).toBeNull();
    expect(await markWelcomeSeen(db, '2026-11-20')).toBe(true);
    expect((await loadGame(db, USER, TODAY)).welcomeSeen).toBe('2026-11-20');
  });

  it('lets only one of two racing tabs set the same gap', async () => {
    const { db } = await setup();
    const won = await Promise.all([
      markWelcomeSeen(db, '2026-11-20'),
      markWelcomeSeen(db, '2026-11-20'),
    ]);
    expect(won.filter(Boolean)).toHaveLength(1);
    expect(await markWelcomeSeen(db, '2026-11-20')).toBe(false);
    expect(await markWelcomeSeen(db, '2026-12-01')).toBe(true);
    // Monotonic: an earlier gap is never set over a later one.
    expect(await markWelcomeSeen(db, '2026-11-25')).toBe(false);
    expect((await loadGame(db, USER, TODAY)).welcomeSeen).toBe('2026-12-01');
  });
});

describe('the level mark', () => {
  it('is raised by the one call that raises it, never lowered', async () => {
    const { db } = await setup();
    expect(await markLevelSeen(db, 2)).toBe(true);
    expect(await markLevelSeen(db, 2)).toBe(false);
    expect(await markLevelSeen(db, 1)).toBe(false);
    expect(await markLevelSeen(db, 3)).toBe(true);
    expect((await loadGame(db, USER, TODAY)).levelSeen).toBe(3);
  });

  it('lets only one of two racing tabs show a level', async () => {
    const { db } = await setup();
    const shown = await Promise.all([markLevelSeen(db, 2), markLevelSeen(db, 2)]);
    expect(shown.filter(Boolean)).toHaveLength(1);
  });
});

describe('the pending level', () => {
  it('keeps the highest level, and is cleared only by a screen that reached it', async () => {
    const { db } = await setup();
    expect((await loadGame(db, USER, TODAY)).levelPending).toBeNull();
    await setLevelPending(db, 3, 1);
    await setLevelPending(db, 2, 1);
    expect((await loadGame(db, USER, TODAY)).levelPending).toBe(3);
    await clearLevelPending(db, 2);
    expect((await loadGame(db, USER, TODAY)).levelPending).toBe(3);
    await clearLevelPending(db, 3);
    expect((await loadGame(db, USER, TODAY)).levelPending).toBeNull();
  });

  it('is not recorded for a level the device has shown, or one it began at', async () => {
    const { db } = await setup();
    await setLevelPending(db, 2, 2);
    await markLevelSeen(db, 3);
    await setLevelPending(db, 3, 1);
    expect((await loadGame(db, USER, TODAY)).levelPending).toBeNull();
  });

  it('a claim raises the mark once and can be given back', async () => {
    const { db } = await setup();
    await setLevelPending(db, 2, 1);
    expect(await claimLevel(db, 2)).toEqual({ raised: true, prev: null });
    expect(await claimLevel(db, 2)).toEqual({ raised: false, prev: 2 });
    await giveBackLevel(db, 2, null);
    // Handed back one below the level, so the pending level is still offerable.
    const back = await loadGame(db, USER, TODAY);
    expect(back.levelSeen).toBe(1);
    expect(back.levelPending).toBe(2);
    await markLevelSeen(db, 2);
    expect(await claimLevel(db, 3)).toEqual({ raised: true, prev: 2 });
    await giveBackLevel(db, 3, 2);
    expect((await loadGame(db, USER, TODAY)).levelSeen).toBe(2);
    await giveBackLevel(db, 5, 1);
    expect((await loadGame(db, USER, TODAY)).levelSeen).toBe(2);
  });
});

describe('XP from amount habits (M11)', () => {
  it('counts a day once, at the entry that reached the target', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(
      db,
      ctx,
      { ...habit, amount: { target: 5, unit: 'glasses' } },
      TODAY,
    );
    await logAmount(db, ctx, h.id, TODAY, 3, 'add', TODAY);
    expect(xpOf(await loadGame(db, USER, TODAY).then((g) => g.xp)).total).toBe(0);
    await logAmount(db, ctx, h.id, TODAY, 2, 'add', TODAY);
    const reached = xpOf((await loadGame(db, USER, TODAY)).xp);
    await logAmount(db, ctx, h.id, TODAY, 4, 'add', TODAY);
    await logAmount(db, ctx, h.id, TODAY, 6, 'remove', TODAY);
    expect(xpOf((await loadGame(db, USER, TODAY)).xp).total).toBe(reached.total);
    expect(reached.total).toBeGreaterThan(0);
  });
});
