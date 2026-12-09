import { describe, expect, it } from 'vitest';
import type { CheckinEvent, ScheduleVersion } from './habits';
import {
  closestQuest,
  hash32,
  openQuestWeeks,
  questRef,
  questShare,
  weekQuests,
  type QuestHabit,
  type QuestInput,
} from './quests';
import { computeXp, questXp } from './xp';

let n = 0;
const sched = (
  rule: ScheduleVersion['rule'],
  extra: Partial<ScheduleVersion> = {},
): ScheduleVersion => ({
  id: `v${++n}`,
  created_hlc: String(n).padStart(6, '0'),
  effective_from: '2026-01-01',
  rule,
  times_per_week: null,
  days: null,
  deleted_at: null,
  ...extra,
});
const tick = (
  habit_id: string,
  local_date: string,
  action: 'add' | 'remove' = 'add',
): CheckinEvent => ({
  id: `c${++n}`,
  habit_id,
  local_date,
  action,
  created_hlc: String(n).padStart(6, '0'),
  deleted_at: null,
});
const habit = (
  id: string,
  schedules: ScheduleVersion[],
  extra: Partial<QuestHabit> = {},
): QuestHabit => ({
  id,
  name: id,
  area_id: null,
  schedules,
  archivedOn: null,
  deletedOn: null,
  ...extra,
});

const WEEK = '2026-12-07';
const base = (over: Partial<QuestInput> = {}): QuestInput => ({
  userId: 'u1',
  week: WEEK,
  weekStart: 1,
  today: '2026-12-09',
  habits: [habit('read', [sched('times_per_week', { times_per_week: 4 })])],
  areas: [],
  ticks: [],
  journalOn: false,
  journalDays: new Set(),
  moodDays: new Set(),
  moodOn: true,
  tasksOn: false,
  taskDoneDates: [],
  openTasksAtStart: 0,
  ...over,
});
const keys = (i: QuestInput) => weekQuests(i).map((q) => q.key);

describe('weekQuests picks', () => {
  it('is deterministic, and differs by user and week', () => {
    const wide = base({
      journalOn: true,
      tasksOn: true,
      openTasksAtStart: 9,
      areas: [{ id: 'a', name: 'Craft' }],
      habits: [
        habit('x', [sched('times_per_week', { times_per_week: 4 })], { area_id: 'a' }),
        habit('y', [sched('daily')], { area_id: 'a' }),
      ],
    });
    expect(keys(wide)).toEqual(keys(wide));
    expect(keys(wide)).toHaveLength(3);
    const seen = new Set<string>();
    for (const userId of ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'])
      seen.add(keys({ ...wide, userId }).join());
    expect(seen.size).toBeGreaterThan(1);
  });

  it('offers a template only when its needs are met', () => {
    expect(keys(base())).toEqual(
      ['habit', 'mood'].sort((a, b) => hash32(`u1|${WEEK}|${a}`) - hash32(`u1|${WEEK}|${b}`)),
    );
    expect(keys(base({ moodOn: false }))).toEqual(['habit']);
    const slim = base({
      habits: [habit('one', [sched('times_per_week', { times_per_week: 1 })])],
      moodOn: false,
    });
    expect(keys(slim)).toEqual([]);
    expect(keys(base({ journalOn: true, moodOn: false }))).toContain('pair');
    expect(keys(base({ tasksOn: true, openTasksAtStart: 4, moodOn: false }))).not.toContain(
      'tasks',
    );
    expect(keys(base({ tasksOn: true, openTasksAtStart: 5, moodOn: false }))).toContain('tasks');
  });

  it('starts in the first week that begins after the first habit was made', () => {
    const made = base({ habits: [habit('h', [sched('daily', { effective_from: WEEK })])] });
    expect(weekQuests(made)).toEqual([]);
    const before = base({
      habits: [habit('h', [sched('daily', { effective_from: '2026-12-06' })])],
    });
    expect(weekQuests(before).length).toBeGreaterThan(0);
  });

  it('leaves out a habit archived before the week, or one made later', () => {
    const gone = base({
      moodOn: false,
      habits: [habit('h', [sched('daily')], { archivedOn: '2026-12-03' })],
    });
    expect(weekQuests(gone)).toEqual([]);
  });

  it('picks the habit with the lowest share of the last four weeks', () => {
    const q = weekQuests(
      base({
        moodOn: false,
        habits: [habit('steady', [sched('daily')]), habit('slipping', [sched('daily')])],
        ticks: ['2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-11-30'].flatMap(
          (d) => [tick('steady', d)],
        ),
      }),
    );
    expect(q).toHaveLength(1);
    expect(q[0]!.habitName).toBe('slipping');
  });
});

const pairOf = (i: QuestInput) => weekQuests(i).find((q) => q.key === 'pair')!;

describe('weekQuests progress', () => {
  const pairInput = (over: Partial<QuestInput> = {}) =>
    base({
      journalOn: true,
      moodOn: false,
      habits: [habit('work', [sched('times_per_week', { times_per_week: 3 })])],
      ...over,
    });

  it('judges parts on the week, and a later edit of the habit changes nothing', () => {
    const q = pairOf(
      pairInput({
        ticks: [tick('work', '2026-12-07'), tick('work', '2026-12-08')],
        journalDays: new Set(['2026-12-07', '2026-12-08', '2026-12-09']),
        habits: [
          habit('work', [
            sched('times_per_week', { times_per_week: 3 }),
            sched('times_per_week', { times_per_week: 6, effective_from: '2026-12-08' }),
          ]),
        ],
      }),
    );
    expect(q.key).toBe('pair');
    expect(q.parts.map((p) => [p.kind, p.done, p.of])).toEqual([
      ['days', 2, 3],
      ['journal', 3, 5],
    ]);
    expect(q.met).toBe(false);
    expect(q.xp).toBe(100);
  });

  it('is met when every part is, and an undone tick un-meets the progress', () => {
    const ticks = ['2026-12-07', '2026-12-08', '2026-12-09'].map((d) => tick('work', d));
    const journalDays = new Set([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    expect(pairOf(pairInput({ ticks, journalDays, today: '2026-12-11' })).met).toBe(true);
    const undone = [...ticks, tick('work', '2026-12-09', 'remove')];
    expect(pairOf(pairInput({ ticks: undone, journalDays, today: '2026-12-11' })).met).toBe(false);
  });

  it('says a part cannot be reached when too few days are left', () => {
    const q = pairOf(pairInput({ today: '2026-12-12', journalDays: new Set(['2026-12-07']) }));
    const journal = q.parts.find((p) => p.kind === 'journal')!;
    expect(journal.cant).toBe(true);
    const days = q.parts.find((p) => p.kind === 'days')!;
    expect(days.cant).toBe(true);
    const later = pairOf(pairInput({ today: '2026-12-14', journalDays: new Set(['2026-12-07']) }));
    expect(later.parts.every((p) => !p.cant)).toBe(true);
  });

  it('drops the part of a habit archived mid-week and ends a quest left with none', () => {
    const q = weekQuests(
      base({
        moodOn: false,
        habits: [habit('h', [sched('daily')], { archivedOn: '2026-12-08' })],
        ticks: [],
      }),
    )[0]!;
    expect(q.parts).toEqual([]);
    expect(q.ended).toBe(true);
    expect(q.met).toBe(false);
  });

  it('asks every habit of an area, listing three', () => {
    const habits = ['a', 'b', 'c', 'd', 'e'].map((id) =>
      habit(id, [sched('daily')], { area_id: 'craft' }),
    );
    const q = weekQuests(
      base({ moodOn: false, habits, areas: [{ id: 'craft', name: 'Craft' }] }),
    ).find((x) => x.key === 'area')!;
    expect(q.areaName).toBe('Craft');
    expect(q.parts).toHaveLength(5);
    expect(q.more).toBe(2);
    expect(q.xp).toBe(75);
  });

  it('counts mood days, tasks and the short week', () => {
    const mood = weekQuests(
      base({ moodDays: new Set(['2026-12-07', '2026-12-09', '2026-12-20']) }),
    ).find((q) => q.key === 'mood')!;
    expect(mood.parts[0]).toMatchObject({ done: 2, of: 7 });
    const tasks = weekQuests(
      base({
        moodOn: false,
        tasksOn: true,
        openTasksAtStart: 6,
        taskDoneDates: ['2026-12-06', '2026-12-07', '2026-12-08'],
      }),
    ).find((q) => q.key === 'tasks')!;
    expect(tasks.parts[0]).toMatchObject({ done: 2, of: 5 });
    const short = pairOf(pairInput({ weekLength: 5 }));
    expect(short.parts.find((p) => p.kind === 'journal')!.of).toBe(3);
  });
});

describe('quest helpers', () => {
  it('names a quest by week and template, and pays by template', () => {
    expect(questRef(WEEK, 'pair')).toBe('2026-12-07:pair');
    expect(questXp('2026-12-07:pair')).toBe(100);
    expect(questXp('2026-12-07:area')).toBe(75);
    expect(questXp('2026-12-07:nope')).toBe(0);
  });

  it('pays once per quest and never takes it back', () => {
    const xp = computeXp({
      ticks: [],
      schedulesOf: () => [],
      links: [],
      moodDates: [],
      weekStart: 1,
      today: WEEK,
      questEvents: [
        { ref_id: '2026-12-07:pair', local_date: WEEK },
        { ref_id: '2026-12-07:pair', local_date: WEEK },
        { ref_id: '2026-12-07:mood', local_date: WEEK },
      ],
    });
    expect(xp.total).toBe(150);
    expect(xp.quests).toBe(2);
  });

  it('finds the share and the closest unfinished quest', () => {
    const quest = (done: number, of: number, extra = {}) => ({
      parts: [{ kind: 'days' as const, name: 'x', habitId: null, done, of, cant: false }],
      ended: false,
      done: false,
      ...extra,
    });
    expect(questShare(quest(2, 4))).toEqual({ done: 2, of: 4 });
    const list = [
      quest(1, 4),
      quest(3, 4),
      quest(4, 4, { done: true }),
      quest(3, 4, { ended: true }),
    ];
    expect(closestQuest(list)).toBe(list[1]);
    expect(closestQuest([quest(4, 4, { done: true })])).toBeNull();
  });

  it('keeps last week open until its logging window closes', () => {
    expect(openQuestWeeks('2026-12-07', '2026-12-07')).toEqual(['2026-11-30', '2026-12-07']);
    expect(openQuestWeeks('2026-12-12', '2026-12-07')).toEqual(['2026-11-30', '2026-12-07']);
    expect(openQuestWeeks('2026-12-13', '2026-12-07')).toEqual(['2026-12-07']);
  });
});

describe('pick rules (#205)', () => {
  it('pair takes the habit with the most due days, area the area with the most live habits', () => {
    const habits = [
      habit('few', [sched('times_per_week', { times_per_week: 3 })]),
      habit('most', [sched('daily')]),
      habit('a1', [sched('daily')], { area_id: 'small' }),
      habit('a2', [sched('daily')], { area_id: 'small' }),
      habit('b1', [sched('daily')], { area_id: 'big' }),
      habit('b2', [sched('daily')], { area_id: 'big' }),
      habit('b3', [sched('daily')], { area_id: 'big' }),
    ];
    const qs = weekQuests(
      base({
        habits,
        journalOn: true,
        moodOn: false,
        areas: [
          { id: 'small', name: 'Small' },
          { id: 'big', name: 'Big' },
        ],
      }),
    );
    const pair = qs.find((q) => q.key === 'pair');
    const area = qs.find((q) => q.key === 'area');
    if (pair) expect(pair.habitDays).toBe(7);
    if (area) expect(area.areaName).toBe('Big');
    expect(pair ?? area).toBeDefined();
  });
});

describe('ended by a deleted habit (#210)', () => {
  it('says whether the habit was deleted', () => {
    const q = (extra: Partial<QuestHabit>) =>
      weekQuests(
        base({
          moodOn: false,
          habits: [habit('read', [sched('times_per_week', { times_per_week: 4 })], extra)],
        }),
      ).find((x) => x.key === 'habit')!;
    expect(q({ deletedOn: '2026-12-08' })).toMatchObject({ ended: true, goneDeleted: true });
    expect(q({ archivedOn: '2026-12-08' })).toMatchObject({ ended: true, goneDeleted: false });
  });
});
