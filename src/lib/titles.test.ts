import { describe, expect, it } from 'vitest';
import { energyWord, moodWord } from './mood';
import { moodNote } from './results-text';
import { pageTitle, tabOf } from './titles';

describe('titles', () => {
  it('names the hub in the page title, GritHouse by default', () => {
    expect(pageTitle('Today')).toBe('Today · GritHouse');
    expect(pageTitle('Today', 'Base camp')).toBe('Today · Base camp');
  });
  it('knows which routes are a tab’s own screen', () => {
    expect(tabOf('/')).toBe('today');
    expect(tabOf('/more')).toBe('more');
    expect(tabOf('/journal/new')).toBeNull();
    expect(tabOf('/results')).toBeNull();
  });
});

describe('mood words', () => {
  it('use the given words and the defaults otherwise', () => {
    expect(moodWord(4)).toBe('Good');
    expect(moodWord(4, ['a', 'b', 'c', 'Fine', 'e'])).toBe('Fine');
    expect(energyWord(1)).toBe('Drained');
    expect(moodNote({ moodAverage: '3.8', moodNearest: 4 }, ['a', 'b', 'c', 'Fine', 'e'])).toBe(
      'Average 3.8 (Fine).',
    );
  });
});
