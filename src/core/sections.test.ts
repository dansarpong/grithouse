import { describe, expect, it } from 'vitest';
import { parsePrefs, type SectionPref } from './prefs';
import {
  columns,
  listed,
  move,
  moveTo,
  moved,
  resetSections,
  setShown,
  shownIds,
  toStored,
} from './sections';

const def = (): SectionPref[] => resetSections();
const ids = (l: SectionPref[]) => l.map((s) => s.id);

describe('sections', () => {
  it('lists the default order', () => {
    expect(ids(def())).toEqual(['areas', 'mood', 'habits', 'tasks', 'freezes', 'reading']);
    expect(def().find((x) => x.id === 'reading')!.shown).toBe(false);
  });
  it('leaves out tasks when the module is off', () => {
    expect(ids(listed(def(), { tasks: false, lists: true }))).toEqual([
      'areas',
      'mood',
      'habits',
      'freezes',
      'reading',
    ]);
    expect(shownIds(def(), { tasks: false, lists: true })).not.toContain('tasks');
  });
  it('leaves out Reading when Reading and Ideas is off', () => {
    expect(ids(listed(def(), { tasks: true, lists: false }))).not.toContain('reading');
    expect(shownIds(def(), { tasks: true, lists: true })).not.toContain('reading');
  });
  it('moves one place and stops at the ends', () => {
    const all = def();
    const up = move(all, listed(all, { tasks: true, lists: true }), 'mood', -1);
    expect(ids(up)).toEqual(['mood', 'areas', 'habits', 'tasks', 'freezes', 'reading']);
    expect(ids(move(all, all, 'areas', -1))).toEqual(ids(all));
    expect(ids(move(all, all, 'reading', 1))).toEqual(ids(all));
  });
  it('keeps unlisted sections after the listed ones when moving', () => {
    const all = def();
    const vis = listed(all, { tasks: false, lists: true });
    expect(ids(moveTo(all, vis, 'freezes', 0))).toEqual([
      'freezes',
      'areas',
      'mood',
      'habits',
      'reading',
      'tasks',
    ]);
  });
  it('never hides Habits and keeps shown flags through a move', () => {
    const all = setShown(setShown(def(), 'habits', false), 'mood', false);
    expect(all.find((s) => s.id === 'habits')!.shown).toBe(true);
    const next = move(all, all, 'mood', 1);
    expect(next.find((s) => s.id === 'mood')!.shown).toBe(false);
    expect(shownIds(next, { tasks: true, lists: true })).not.toContain('mood');
  });
  it('splits laptop columns', () => {
    expect(columns(['mood', 'habits', 'tasks'])).toEqual({
      main: ['habits'],
      aside: ['mood', 'tasks'],
    });
  });
  it('round-trips through the stored form', () => {
    const all = setShown(def(), 'areas', false);
    const raw = { sections: toStored(all) };
    expect(parsePrefs(raw).sections).toEqual(all);
  });
  it('announces the new position', () => {
    expect(moved('mood', 2, 6)).toBe('Mood moved to position 2 of 6.');
  });
});
