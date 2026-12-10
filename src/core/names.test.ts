import { describe, expect, it } from 'vitest';
import { duplicateWords, lengthError, sameNames, showCount, storedName } from './names';
import {
  DEFAULT_LEVEL_NAMES,
  DEFAULT_MOOD_WORDS,
  levelNameOf,
  moodWordsOf,
  parsePrefs,
  tabName,
} from './prefs';

describe('names', () => {
  it('limits count code points after trimming', () => {
    expect(lengthError('  ' + 'a'.repeat(16) + '  ', 16)).toBeNull();
    expect(lengthError('a'.repeat(17), 16)).toBe('Up to 16 characters.');
    expect(lengthError('😀'.repeat(16), 16)).toBeNull();
  });
  it('shows the counter from 85% of the limit', () => {
    expect(showCount('a'.repeat(25), 30)).toBe(false);
    expect(showCount('a'.repeat(26), 30)).toBe(true);
  });
  it('stores null for an empty name or the default itself', () => {
    expect(storedName('  ', 'Today')).toBeNull();
    expect(storedName('Today', 'Today')).toBeNull();
    expect(storedName(' Base ', 'Today')).toBe('Base');
  });
  it('flags the later of two equal words, defaults included', () => {
    expect(duplicateWords(['Rough', 'Low', 'Okay', 'Good', 'Great'], DEFAULT_MOOD_WORDS)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    expect(duplicateWords(['Rough', 'low', '', 'Good', 'Low'], DEFAULT_MOOD_WORDS)).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(duplicateWords(['Okay', '', '', '', ''], DEFAULT_MOOD_WORDS)).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);
  });
  it('compares stored lists', () => {
    expect(sameNames([null, 'a'], [null, 'a'])).toBe(true);
    expect(sameNames([null, 'a'], [null, 'b'])).toBe(false);
  });
  it('reads names from prefs with defaults', () => {
    const p = parsePrefs({
      tab_names: { today: 'Base', goals: 'x'.repeat(17) },
      level_names: [null, 'Reg', null, null, 'Pro'],
      mood_words: { mood: [null, null, null, 'Fine', null] },
    });
    expect(tabName(p, 'today')).toBe('Base');
    expect(tabName(p, 'goals')).toBe('Goals');
    expect(levelNameOf(p, 4)).toBe('Reg');
    expect(levelNameOf(p, 5)).toBe(DEFAULT_LEVEL_NAMES[2]);
    expect(levelNameOf(p, 12)).toBe('Pro');
    expect(moodWordsOf(p)[3]).toBe('Fine');
  });
});
