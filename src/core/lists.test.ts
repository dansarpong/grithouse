import { describe, expect, it } from 'vitest';
import type { ListItem } from './types';
import {
  assertFinishedOn,
  assertListInput,
  finishedText,
  firstLine,
  lastOrder,
  openCount,
  orderForMove,
  sectionItems,
  sectionName,
  subOf,
} from './lists';

let n = 0;
function item(over: Partial<ListItem>): ListItem {
  n++;
  return {
    id: `id-${String(n).padStart(3, '0')}`,
    user_id: 'u',
    created_hlc: `h${String(n).padStart(3, '0')}`,
    updated_hlc: `h${String(n).padStart(3, '0')}`,
    device_id: 'd',
    deleted_at: null,
    field_hlc: {},
    list: 'reading',
    title: `t${n}`,
    note: null,
    status: 'next',
    finished_on: null,
    sort_order: 0,
    ...over,
  };
}

describe('sections', () => {
  it('names the sections per list', () => {
    expect(['now', 'next', 'finished'].map((s) => sectionName('reading', s as 'now'))).toEqual([
      'Reading now',
      'Next',
      'Finished',
    ]);
    expect(['now', 'next', 'finished'].map((s) => sectionName('ideas', s as 'now'))).toEqual([
      'Working on',
      'Later',
      'Done',
    ]);
  });

  it('keeps the user’s order in now and next, ties by creation', () => {
    const a = item({ sort_order: 2 });
    const b = item({ sort_order: 1 });
    const c = item({ sort_order: 1 });
    expect(sectionItems([a, b, c], 'reading', 'next').map((i) => i.id)).toEqual([b.id, c.id, a.id]);
  });

  it('lists finished items by most recent day first', () => {
    const a = item({ status: 'finished', finished_on: '2026-11-02' });
    const b = item({ status: 'finished', finished_on: '2026-12-01' });
    expect(sectionItems([a, b], 'reading', 'finished').map((i) => i.id)).toEqual([b.id, a.id]);
  });

  it('leaves out the other list and deleted items, and counts the live unfinished', () => {
    const items = [
      item({ status: 'now' }),
      item({ status: 'next', deleted_at: '2026-12-01T00:00:00Z' }),
      item({ list: 'ideas' }),
      item({ status: 'finished', finished_on: '2026-12-01' }),
    ];
    expect(openCount(items, 'reading')).toBe(1);
    expect(openCount(items, 'ideas')).toBe(1);
  });
});

describe('rows', () => {
  it('takes the note’s first non-blank line, and says when it was finished', () => {
    expect(firstLine(null)).toBe('');
    expect(firstLine('\n  \n Chapter 4 next. \nmore')).toBe('Chapter 4 next.');
    expect(finishedText('2026-11-02', '2026-12-08')).toBe('Finished 2 Nov');
    expect(finishedText('2025-11-02', '2026-12-08')).toBe('Finished 2 Nov 2025');
    expect(subOf(item({ note: 'x\ny' }), '2026-12-08')).toBe('x');
    expect(
      subOf(item({ status: 'finished', finished_on: '2026-11-02', note: 'x' }), '2026-12-08'),
    ).toBe('Finished 2 Nov');
  });
});

describe('ordering', () => {
  const rows = [item({ sort_order: 1 }), item({ sort_order: 2 }), item({ sort_order: 4 })];

  it('puts a new item last', () => {
    expect(lastOrder(rows, 'reading', 'next')).toBe(5);
    expect(lastOrder(rows, 'reading', 'now')).toBe(0);
  });

  it('moves one place to the midpoint of the two rows it lands between', () => {
    expect(orderForMove(rows, 0, 1)).toBe(3);
    expect(orderForMove(rows, 2, -1)).toBe(1.5);
    expect(orderForMove(rows, 1, 1)).toBe(5);
    expect(orderForMove(rows, 1, -1)).toBe(0);
    expect(orderForMove(rows, 0, -1)).toBeNull();
    expect(orderForMove(rows, 2, 1)).toBeNull();
  });
});

describe('limits', () => {
  it('mirrors the database checks', () => {
    expect(() => assertListInput({ title: '  ', note: null })).toThrow();
    expect(() => assertListInput({ title: 'a'.repeat(301), note: null })).toThrow();
    expect(() => assertListInput({ title: '😀'.repeat(300), note: null })).not.toThrow();
    expect(() => assertListInput({ title: 'a', note: 'b'.repeat(5001) })).toThrow();
  });

  it('allows a finished day of today or earlier only', () => {
    expect(() => assertFinishedOn('2026-12-08', '2026-12-08')).not.toThrow();
    expect(() => assertFinishedOn('2026-12-09', '2026-12-08')).toThrow();
    expect(() => assertFinishedOn('2026-13-01', '2026-12-08')).toThrow();
    expect(() => assertFinishedOn('nope', '2026-12-08')).toThrow();
  });
});
