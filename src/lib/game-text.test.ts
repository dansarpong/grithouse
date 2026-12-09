import { describe, expect, it } from 'vitest';
import { levelUpSentence, xpParts } from './game-text';

const up = (o: Partial<Parameters<typeof levelUpSentence>[0]>) => ({
  xp: 1500,
  ticks: 61,
  weeks: 4,
  moods: 0,
  reviews: 0,
  quests: 0,
  days: 23,
  ...o,
});

describe('level-up sentence', () => {
  it('names ticks and weekly targets', () => {
    expect(levelUpSentence(up({}))).toBe(
      '1,500 XP. It came from 61 ticks and 4 weekly targets over 23 days. XP never goes down.',
    );
  });
  it('lists three parts with commas and a final and', () => {
    expect(levelUpSentence(up({ moods: 9 }))).toBe(
      '1,500 XP. It came from 61 ticks, 4 weekly targets and 9 mood check-ins over 23 days. XP never goes down.',
    );
  });
  it('agrees counts with their nouns and leaves zero parts out', () => {
    expect(levelUpSentence(up({ xp: 110, ticks: 9, weeks: 0, moods: 1, days: 4 }))).toBe(
      '110 XP. It came from 9 ticks and 1 mood check-in over 4 days. XP never goes down.',
    );
    expect(xpParts({ ticks: 1, weeks: 1, moods: 1, reviews: 0, quests: 0 })).toBe(
      '1 tick, 1 weekly target and 1 mood check-in',
    );
    expect(xpParts({ ticks: 1, weeks: 1, moods: 1, reviews: 1, quests: 0 })).toBe(
      '1 tick, 1 weekly target, 1 mood check-in and 1 weekly review',
    );
    expect(xpParts({ ticks: 0, weeks: 0, moods: 0, reviews: 3, quests: 0 })).toBe(
      '3 weekly reviews',
    );
  });
  it('reads a one-day span as all today', () => {
    expect(levelUpSentence(up({ xp: 105, ticks: 10, weeks: 0, days: 1 }))).toBe(
      '105 XP. It came from 10 ticks, all today. XP never goes down.',
    );
  });
});

describe('quests in the sentence (#202)', () => {
  it('lists quests after the rest, singular for one', () => {
    expect(
      levelUpSentence(up({ xp: 150, ticks: 61, weeks: 4, moods: 9, quests: 2, days: 23 })),
    ).toBe(
      '150 XP. It came from 61 ticks, 4 weekly targets, 9 mood check-ins and 2 quests over 23 days. XP never goes down.',
    );
    expect(xpParts({ ticks: 0, weeks: 0, moods: 0, reviews: 0, quests: 1 })).toBe('1 quest');
  });
});
