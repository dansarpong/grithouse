import { describe, expect, it } from 'vitest';
import type { Quest } from '../core/quests';
import { viewOf } from './quest-view';

const ended = (goneDeleted: boolean): Quest =>
  ({
    key: 'habit',
    ref: '2026-12-07:habit',
    week: '2026-12-07',
    xp: 50,
    habitName: 'Read',
    areaName: null,
    habitDays: 4,
    journalDays: 0,
    more: 0,
    parts: [],
    met: false,
    ended: true,
    goneDeleted,
  }) as Quest;

describe('ended line', () => {
  it('names an archived habit and says nothing for a deleted one (#210)', () => {
    expect(viewOf(ended(false), new Set()).note).toBe('Ended: its habit was archived.');
    expect(viewOf(ended(true), new Set()).note).toBe('');
  });
});
