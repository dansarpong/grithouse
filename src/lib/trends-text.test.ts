import { describe, expect, it } from 'vitest';
import type { TrendBar } from '../core/trends';
import { axisEnds, barLine, periodLabel, tableHead, valueText } from './trends-text';

const bar = (over: Partial<TrendBar>): TrendBar => ({
  first: '2026-09-21',
  last: '2026-09-27',
  due: 5,
  hit: 2,
  ticks: 18,
  mood: 3.5,
  current: false,
  ...over,
});

describe('trends text', () => {
  it('labels weeks and months', () => {
    expect(periodLabel(bar({}), 'week')).toBe('Week of 21 Sep');
    expect(periodLabel(bar({ first: '2026-09-01' }), 'month')).toBe('September 2026');
    expect(periodLabel(bar({ current: true }), 'month')).toBe('This month, so far');
  });
  it('words the tapped-bar line per chart', () => {
    expect(barLine('ticks', bar({}), 'week')).toBe('Week of 21 Sep · 18 check-ins');
    expect(barLine('ticks', bar({ ticks: 1 }), 'week')).toBe('Week of 21 Sep · 1 check-in');
    expect(barLine('mood', bar({}), 'week')).toBe('Week of 21 Sep · mood 3.5');
    expect(barLine('mood', bar({ mood: null }), 'week')).toBe('Week of 21 Sep · No mood logged');
    expect(barLine('targets', bar({ first: '2026-09-01', hit: 7, due: 10 }), 'month')).toBe(
      'September 2026 · 70%',
    );
  });
  it('words table cells and headings', () => {
    expect(valueText('targets', bar({ due: 0 }), 'week')).toBe('Nothing due');
    expect(tableHead('mood')).toBe('Average mood');
    expect(tableHead('ticks')).toBe('Check-ins');
  });
  it('starts the Year axis with the month and year', () => {
    expect(axisEnds([bar({ first: '2026-01-01' })], 'month')[0]).toBe('Jan 2026');
    expect(axisEnds([bar({ first: '2026-06-15' })], 'week')[0]).toBe('15 Jun');
  });
});
