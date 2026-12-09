import { describe, expect, it } from 'vitest';
import { amountWeeks, reachedText, ruleText, runCells, runLabel, typedFacts } from './goal-detail';
import { countOf, figureOf, listCount, typeName } from './goal-figure';
import { readBackTyped, type TypedGuide } from './goal-guide-text';

const base: TypedGuide = {
  type: 'amount',
  unit: 'min',
  weights: [],
  target: 1000,
  starts: null,
  ends: '2027-12-31',
  today: '2026-12-06',
  weekStart: 1,
  editing: false,
  count: 0,
};

describe('typed goal text', () => {
  it('names and counts each type', () => {
    expect(typeName('streak')).toBe('Run');
    const amount = { type: 'amount' as const, target: 1000, unit: 'min' };
    expect(countOf(amount, 620)).toBe('620/1,000 min');
    expect(countOf({ type: 'streak', target: 30 }, 12)).toBe('12/30 days');
    expect(countOf({ type: 'mixed', target: 100 }, 44)).toBe('44%');
    expect(listCount(amount, 620, 'in_progress')).toBe('620 / 1,000 min');
    expect(figureOf(amount, 620, false)).toEqual({ big: '620', small: '/ 1,000 min' });
    expect(figureOf({ type: 'streak', target: 30 }, 12, true).small).toBe('/ 30 days in a row');
    expect(figureOf({ type: 'mixed', target: 100 }, 44, true)).toEqual({
      big: '44%',
      small: 'of the way',
    });
  });

  it('writes the rule sentence and the reached line', () => {
    const dates = { starts_on: null, ends_on: '2027-12-31' };
    expect(ruleText({ type: 'amount', unit: 'min', ...dates }, [], '2026-12-06')).toMatch(
      /^Adds up the min logged\. Ends /,
    );
    expect(ruleText({ type: 'streak', unit: null, ...dates }, [], '2026-12-06')).toMatch(
      /^The longest run of days on which every linked habit due was done\./,
    );
    expect(ruleText({ type: 'mixed', unit: null, ...dates }, [], '2026-12-06')).toMatch(
      /^Its projects’ tasks and its habits’ due days, weighted\./,
    );
    expect(reachedText({ type: 'streak', target: 30, unit: null })).toBe(
      'You’ve reached your target of 30 days in a row.',
    );
  });

  it('reads back an Amount goal with its pace, or without an end date', () => {
    const [line] = readBackTyped(base, [{ name: 'Meditate', kind: 'habit' }]).lines;
    expect(line).toMatch(/^Every min logged by Meditate counts, from today to 31 December 2027\./);
    expect(line).toMatch(/Aim: 1,000 min, about \d+(\.\d)? min a week\.$/);
    const open = readBackTyped({ ...base, ends: null }, [{ name: 'Meditate', kind: 'habit' }]);
    expect(open.lines[0]).toBe(
      'Every min logged by Meditate counts, from today, with no end date. Aim: 1,000 min.',
    );
    expect(readBackTyped(base, []).lines[0]).toMatch(/^Nothing feeds this goal yet/);
  });

  it('reads back a Run goal for one habit and for several', () => {
    const run: TypedGuide = { ...base, type: 'streak', target: 30, ends: '2027-03-31' };
    expect(readBackTyped(run, [{ name: 'Meditate', kind: 'habit' }]).lines[0]).toBe(
      'A day joins the run when Meditate is done on a day it’s due, from today to 31 March 2027. Aim: 30 days in a row.',
    );
    expect(
      readBackTyped(run, [
        { name: 'Meditate', kind: 'habit' },
        { name: 'Lights out by 11', kind: 'habit' },
      ]).lines[0],
    ).toContain('when Meditate and Lights out by 11 are each done on the days they’re due');
  });

  it('reads back a Mixed goal with its weights, equal or not, and many items', () => {
    const items = [
      { name: 'Sync engine', kind: 'project' as const },
      { name: 'Code for an hour', kind: 'habit' as const },
    ];
    const mixed: TypedGuide = { ...base, type: 'mixed', ends: '2027-03-31', weights: ['50', '50'] };
    expect(readBackTyped(mixed, items).lines[0]).toBe(
      'Sync engine’s tasks and Code for an hour’s due days count, equally, from today to 31 March 2027. Aim: 100%.',
    );
    expect(readBackTyped({ ...mixed, weights: ['60', '20'] }, items).lines[0]).toContain(
      'weighted 60 and 20',
    );
    const many = [
      ...items,
      { name: 'A', kind: 'habit' as const },
      { name: 'B', kind: 'habit' as const },
    ];
    expect(readBackTyped({ ...mixed, weights: ['1', '1', '1', '1'] }, many).lines[0]).toContain(
      'Sync engine, Code for an hour and 2 more count',
    );
  });

  it('lists the facts of each type, dropping time and pace without an end date', () => {
    const amount = { type: 'amount' as const, target: 1000, unit: 'min', starts_on: null };
    expect(typedFacts({ ...amount, ends_on: null }, 620, '2026-12-06', undefined, 0)).toEqual([
      ['To go', '380 min'],
    ]);
    const timed = typedFacts({ ...amount, ends_on: '2027-12-31' }, 620, '2026-12-06', undefined, 0);
    expect(timed.map(([k]) => k)).toEqual(['To go', 'Weeks left', 'Pace needed']);
    const run = { type: 'streak' as const, target: 30, unit: null, starts_on: null };
    const state = { longest: 12, current: 4, restarting: false, moves: [], days: [] };
    expect(typedFacts({ ...run, ends_on: '2027-03-31' }, 12, '2026-12-06', state, 0)).toEqual([
      ['Longest', '12 days'],
      ['Going now', '4 days'],
      ['Days left', '116'],
    ]);
    expect(
      typedFacts({ ...run, ends_on: null }, 12, '2026-12-06', { ...state, restarting: true }, 0)[1],
    ).toEqual(['Going now', 'Starts again next due day']);
  });

  it('sums amounts per week and lays the run grid out by week', () => {
    const weeks = amountWeeks(
      [
        { date: '2026-12-06', amount: 20 },
        { date: '2026-12-01', amount: 15 },
        { date: '2026-11-25', amount: -5 },
      ],
      '2026-12-06',
      1,
    );
    expect(weeks).toHaveLength(8);
    expect(weeks.at(-1)).toEqual({ week: '2026-11-30', count: 35 });
    expect(weeks.at(-2)?.count).toBe(0);
    const cells = runCells(
      [
        { date: '2026-12-05', kind: 'kept' },
        { date: '2026-12-06', kind: 'today' },
      ],
      '2026-12-06',
      1,
    );
    expect(cells).toHaveLength(56);
    expect(cells.at(-2)).toBe('kept');
    expect(cells.at(-1)).toBe('today');
    expect(cells[0]).toBe('blank');
    expect(runLabel(cells)).toContain('1 kept the run');
  });
});
