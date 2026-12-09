import { describe, expect, it } from 'vitest';
import { formatHlc } from '../core/hlc';
import {
  entriesWord,
  groupByMonth,
  monthHeading,
  rowText,
  suggestTags,
  tagCounts,
  versionTime,
  waitingLine,
} from './journal-text';

describe('rowText', () => {
  it('lists a titled entry by its title and a body excerpt', () => {
    expect(rowText({ title: 'Sunday', body: 'One\n\nTwo', tags: [] })).toEqual({
      title: 'Sunday',
      excerpt: 'One Two',
    });
  });
  it('lists an untitled entry by its first line and the rest', () => {
    expect(rowText({ title: '', body: 'First\nSecond\nThird', tags: [] })).toEqual({
      title: 'First',
      excerpt: 'Second Third',
    });
  });
});

describe('lists', () => {
  it('groups by month, the year always shown', () => {
    expect(monthHeading('2026-12-06')).toBe('December 2026');
    const groups = groupByMonth([
      { day: '2026-12-06' },
      { day: '2026-12-01' },
      { day: '2026-11-30' },
    ]);
    expect(groups.map((g) => [g.heading, g.rows.length])).toEqual([
      ['December 2026', 2],
      ['November 2026', 1],
    ]);
  });

  it('counts tags most used first, then A to Z, ignoring case', () => {
    expect(tagCounts([['work', 'ideas'], ['Work'], ['health']]).map((t) => t.tag)).toEqual([
      'work',
      'health',
      'ideas',
    ]);
  });

  it('suggests used tags that contain what is typed, at most 5', () => {
    const counts = ['health', 'help desk', 'a', 'b', 'c', 'd', 'e', 'f'].map((tag) => ({
      tag,
      n: 1,
    }));
    expect(suggestTags(counts, 'he')).toEqual(['health', 'help desk']);
    expect(suggestTags(counts, '')).toEqual([]);
  });
});

describe('copy', () => {
  it('words the count line', () => {
    expect(entriesWord(1)).toBe('1 entry');
    expect(entriesWord(12)).toBe('12 entries');
    expect(waitingLine(12, 'waiting')).toBe(
      '12 entries are waiting. Enter your passphrase to read and write.',
    );
    expect(waitingLine(1, 'waiting')).toBe(
      '1 entry is waiting. Enter your passphrase to read and write.',
    );
    expect(waitingLine(0, 'waiting')).toBe('Enter your passphrase to write in it.');
    expect(waitingLine(12, 'here')).toBe('12 entries are here.');
  });

  it('names when a version was edited', () => {
    const at = new Date(2026, 11, 6, 21, 42);
    const stamp = formatHlc({ physical: at.getTime(), counter: 0, node: 'abc' });
    expect(versionTime(stamp, new Date(2026, 11, 6, 23, 0))).toBe('Today, 21:42');
    expect(versionTime(stamp, new Date(2026, 11, 9, 8, 0))).toBe('Sun 6 Dec, 21:42');
  });
});
