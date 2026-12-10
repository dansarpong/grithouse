import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFS,
  droppedKey,
  energyWordsOf,
  levelNameOf,
  moodWordsOf,
  parsePrefs,
  tabName,
} from './prefs';

describe('parsePrefs', () => {
  it('reads nothing as the defaults', () => {
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
    expect(parsePrefs({})).toEqual(DEFAULT_PREFS);
  });

  it('takes valid settings and drops bad ones', () => {
    const p = parsePrefs({
      theme: 'dark',
      accent: 'purple',
      spacing: 'compact',
      module_tasks: false,
    });
    expect(p.theme).toBe('dark');
    expect(p.accent).toBe('red');
    expect(p.spacing).toBe('compact');
    expect(p.tasks).toBe(false);
    expect(p.journal).toBe(true);
    expect(p.lists).toBe(false);
    expect(parsePrefs({ module_lists: true, theme: null }).lists).toBe(true);
    expect(parsePrefs({ theme: null }).theme).toBe('match');
  });

  it('keeps the stored section order, adds missing ones, and never hides Habits', () => {
    const p = parsePrefs({
      sections: [
        ['freezes', false],
        ['habits', false],
        ['nope', true],
        ['freezes', true],
        'junk',
        ['mood', true],
      ],
    });
    expect(p.sections.map((s) => s.id)).toEqual([
      'freezes',
      'habits',
      'mood',
      'areas',
      'tasks',
      'reading',
    ]);
    expect(p.sections.find((s) => s.id === 'freezes')!.shown).toBe(false);
    expect(p.sections.find((s) => s.id === 'habits')!.shown).toBe(true);
    expect(p.sections.find((s) => s.id === 'areas')!.shown).toBe(true);
  });

  it('trims names and ignores empty, long or unknown ones', () => {
    const p = parsePrefs({
      tab_names: { today: '  Base  ', goals: '', tasks: 'x'.repeat(17), nope: 'Hi', more: 'Misc' },
      level_names: ['Rookie', null, '', 'y'.repeat(21), 'Pro'],
      mood_words: { mood: ['Awful', 5, 'Fine'], energy: ['Flat'] },
    });
    expect(p.tabNames).toEqual({ today: 'Base', more: 'Misc' });
    expect(tabName(p, 'today')).toBe('Base');
    expect(tabName(p, 'goals')).toBe('Goals');
    expect(p.levelNames).toEqual(['Rookie', null, null, null, 'Pro']);
    expect(levelNameOf(p, 1)).toBe('Rookie');
    expect(levelNameOf(p, 3)).toBe('Regular');
    expect(levelNameOf(p, 12)).toBe('Pro');
    expect(moodWordsOf(p)).toEqual(['Awful', 'Low', 'Fine', 'Good', 'Great']);
    expect(energyWordsOf(p)).toEqual(['Flat', 'Low', 'Steady', 'Good', 'High']);
  });

  it('counts a name by code points', () => {
    const p = parsePrefs({ tab_names: { today: '😀'.repeat(16), goals: '😀'.repeat(17) } });
    expect(p.tabNames.today).toBeDefined();
    expect(p.tabNames.goals).toBeUndefined();
  });

  it('reads week starts oldest first and drops bad entries', () => {
    const p = parsePrefs({
      week_starts: [
        ['2026-12-13', 7],
        ['2000-01-01', 1],
        ['2026-12-20', 9],
        ['soon', 2],
        ['2027-01-01', 1.5],
      ],
    });
    expect(p.weekStarts).toEqual([
      ['2000-01-01', 1],
      ['2026-12-13', 7],
    ]);
  });

  it('survives values of the wrong shape', () => {
    const p = parsePrefs({
      sections: 'x',
      tab_names: [1],
      level_names: 'x',
      mood_words: 3,
      week_starts: {},
    });
    expect(p).toEqual(DEFAULT_PREFS);
  });
});

describe('cancelled week starts', () => {
  it('100 kept lists, each with a history of three starts, stay under the 16 KB prefs cap and the 32 KB stamp cap', () => {
    const raw: Record<string, unknown> = {};
    const stamps: Record<string, string> = {};
    for (let i = 0; i < 100; i++) {
      const month = String((i % 12) + 1).padStart(2, '0');
      const day = String((i % 27) + 1).padStart(2, '0');
      const list = [
        ['2000-01-01', 1],
        ['2026-01-05', 3],
        [`2027-${month}-${day}`, (i % 7) + 1],
      ] as const;
      const key = droppedKey(list as never);
      raw[key] = { at: '000000000001-0000-x', list };
      stamps[key] = '018f00000000-0000-0123456789ab';
    }
    expect(Object.keys(raw).length).toBeGreaterThan(80);
    expect(new TextEncoder().encode(JSON.stringify(raw)).length).toBeLessThan(16384);
    expect(new TextEncoder().encode(JSON.stringify(stamps)).length).toBeLessThan(32768);
    expect(parsePrefs(raw).weekStartsDropped.length).toBe(Object.keys(raw).length);
  });
});
