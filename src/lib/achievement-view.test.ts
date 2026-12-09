import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, type AchievementProgress } from '../core/achievements';
import { achievementTiles, type TileInput } from './achievement-view';

const p = (
  key: string,
  now: number,
  extra: Partial<AchievementProgress> = {},
): AchievementProgress => {
  const def = ACHIEVEMENTS.find((a) => a.key === key)!;
  return {
    key: def.key,
    met: now >= def.of,
    on: null,
    now: Math.min(now, def.of),
    of: def.of,
    habitId: null,
    goalId: null,
    ...extra,
  };
};
const base = (over: Partial<TileInput> = {}): TileInput => ({
  progress: ACHIEVEMENTS.map((a) => p(a.key, 0)),
  unlocked: new Map(),
  habits: [{ id: 'h1', name: 'Read 20 pages', deletedOn: null }],
  goalName: (id) => (id === 'g1' ? 'Read 6 books' : null),
  tasksOn: true,
  journalOn: true,
  today: '2026-12-09',
  fresh: new Set(),
  ...over,
});
const withProgress = (list: AchievementProgress[], over: Partial<TileInput> = {}) =>
  base({
    progress: ACHIEVEMENTS.map((a) => list.find((x) => x.key === a.key) ?? p(a.key, 0)),
    ...over,
  });

describe('achievementTiles', () => {
  it('orders earned newest first, then the rest by share done', () => {
    const tiles = achievementTiles(
      withProgress([p('days-100', 61, { habitId: 'h1' }), p('review-12', 9), p('perfect-4', 2)], {
        unlocked: new Map([
          ['first-tick', '2026-10-04'],
          ['run-7', '2026-12-06'],
          ['back', '2026-10-18'],
        ]),
      }),
    );
    expect(tiles.slice(0, 3).map((t) => t.key)).toEqual(['run-7', 'back', 'first-tick']);
    expect(tiles.slice(3, 6).map((t) => t.key)).toEqual(['review-12', 'days-100', 'perfect-4']);
    expect(tiles).toHaveLength(18);
  });

  it('reads an earned tile with what earned it and its date, and marks a fresh one New', () => {
    const [tile] = achievementTiles(
      withProgress([p('run-7', 7, { habitId: 'h1', on: '2026-12-06' })], {
        unlocked: new Map([['run-7', '2026-12-06']]),
        fresh: new Set(['run-7']),
      }),
    );
    expect(tile).toMatchObject({
      earned: true,
      isNew: true,
      line: 'Read 20 pages · 6 Dec',
      label: 'First 7-day run, earned 6 December',
    });
    expect(tile!.detail.lines).toEqual([
      'One habit done on 7 of its due days in a row.',
      'Earned Sun 6 Dec by Read 20 pages.',
    ]);
    expect(tile!.detail.link).toEqual({ label: 'Open Read 20 pages', to: '/habits/h1' });
  });

  it('names a deleted source without a link, and keeps the date', () => {
    const [tile] = achievementTiles(
      withProgress([p('run-7', 7, { habitId: 'gone', on: '2026-12-06' })], {
        unlocked: new Map([['run-7', '2026-12-06']]),
      }),
    );
    expect(tile!.line).toBe('6 Dec');
    expect(tile!.detail.lines[1]).toBe('Earned Sun 6 Dec by a habit since deleted.');
    expect(tile!.detail.link).toBeNull();
  });

  it('shows a not-yet tile with its bar, accessible name and the closest habit', () => {
    const tiles = achievementTiles(withProgress([p('days-100', 61, { habitId: 'h1' })]));
    const t = tiles.find((x) => x.key === 'days-100')!;
    expect(t).toMatchObject({
      earned: false,
      line: '61 of 100 · Read 20 pages',
      pct: 61,
      label: '100 days of one habit, not yet, 61 of 100',
    });
    expect(t.detail.lines[1]).toBe('Read 20 pages is closest: 61 of 100 days.');
    expect(tiles.find((x) => x.key === 'first-tick')!.line).toBe('Not yet');
  });

  it('leaves out a module tile that is off and not earned, but keeps an earned one', () => {
    const off = achievementTiles(base({ journalOn: false, tasksOn: false }));
    expect(off.map((t) => t.key)).not.toContain('journal-30');
    expect(off).toHaveLength(16);
    const kept = achievementTiles(
      base({ journalOn: false, unlocked: new Map([['journal-30', '2026-11-01']]) }),
    );
    expect(kept.map((t) => t.key)).toContain('journal-30');
  });
});

describe('sheet lines (#208)', () => {
  it('a not-yet tile with no habit reads its description then "N of M so far."', () => {
    const t = achievementTiles(withProgress([p('review-12', 9)])).find(
      (x) => x.key === 'review-12',
    )!;
    expect(t.detail.lines).toEqual([expect.any(String), '9 of 12 so far.']);
    expect(t.detail.link).toBeNull();
  });
});
