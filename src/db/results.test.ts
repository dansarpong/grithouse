import 'fake-indexeddb/auto';
import { createHabit } from './habit-write';
import { afterEach, describe, expect, it } from 'vitest';
import { computeXp } from '../core';
import { createDb, loadGame, loadRecordContext, setCheckin, type HabitInput } from '.';
import { setMood } from './game-settings';
import { loadWeekData, recordReview } from './results';

const TODAY = '2026-12-06';
const WEEK = '2026-11-23';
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
  const db = createDb(`results-${n++}`);
  dbs.push(db);
  return { db, ctx: await loadRecordContext(db, USER) };
}

const habit: HabitInput = {
  name: 'Stretch',
  icon: 'flag',
  color: 'clay',
  when_cue: '',
  schedule: { rule: 'daily', times_per_week: null, days: null },
};

describe('the Sunday review', () => {
  it('records one event per week and says so only the first time', async () => {
    const { db, ctx } = await setup();
    expect(await recordReview(db, ctx, WEEK, TODAY)).toBe(true);
    expect(await recordReview(db, ctx, WEEK, TODAY)).toBe(false);
    expect(await recordReview(db, ctx, '2026-11-30', '2026-12-13')).toBe(true);
    const events = await db.activity_event.toArray();
    expect(events.map((e) => [e.kind, e.ref_id, e.local_date])).toEqual([
      ['results_viewed', WEEK, TODAY],
      ['results_viewed', '2026-11-30', '2026-12-13'],
    ]);
    const queued = (await db.outbox.toArray()).filter((o) => o.table === 'activity_event');
    expect(queued).toHaveLength(2);
  });

  it('adds 25 XP per reviewed week to what XP is counted from', async () => {
    const { db, ctx } = await setup();
    const game = async () => (await loadGame(db, USER, TODAY)).xp;
    expect((await game()).reviews).toEqual([]);
    await recordReview(db, ctx, WEEK, TODAY);
    await recordReview(db, ctx, WEEK, TODAY);
    const xp = await game();
    expect(xp.reviews).toEqual([WEEK]);
    const total = (reviews: string[]) =>
      computeXp({
        ticks: xp.ticks,
        schedulesOf: () => [],
        links: [],
        moodDates: [],
        reviews,
        weekStart: 1,
        today: TODAY,
      }).total;
    expect(total(xp.reviews)).toBe(25);
  });

  it('is read back for the week it was made for', async () => {
    const { db, ctx } = await setup();
    await recordReview(db, ctx, WEEK, TODAY);
    expect((await loadWeekData(db, WEEK)).reviewedOn).toBe(TODAY);
    expect((await loadWeekData(db, '2026-11-30')).reviewedOn).toBeNull();
  });
});

describe('loadWeekData', () => {
  it('reads the week check-ins and each day latest mood, and nothing outside it', async () => {
    const { db, ctx } = await setup();
    const { habit: h } = await createHabit(db, ctx, habit, '2026-11-01');
    for (const d of ['2026-11-22', '2026-11-23', '2026-11-29', '2026-11-30'])
      await setCheckin(db, ctx, h.id, d, true, d);
    await setMood(db, ctx, '2026-11-24', 2, null);
    await setMood(db, ctx, '2026-11-24', 4, null);
    await setMood(db, ctx, '2026-11-25', 3, null);
    await setMood(db, ctx, '2026-11-25', null, null);
    await setMood(db, ctx, '2026-11-30', 5, null);
    const data = await loadWeekData(db, WEEK);
    expect(data.checkins.map((c) => c.local_date).sort()).toEqual(['2026-11-23', '2026-11-29']);
    expect(data.moods).toEqual({ '2026-11-24': 4, '2026-11-25': null });
  });
});
