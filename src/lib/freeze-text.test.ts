import { describe, expect, it } from 'vitest';
import {
  areaCoveredLine,
  areaDeleteText,
  areaSubline,
  freezeCount,
  namesText,
  promptText,
  resultsCoveredLine,
  reversedText,
  ringName,
} from './freeze-text';

describe('freeze text', () => {
  it('counts freezes', () => {
    expect([0, 1, 2].map(freezeCount)).toEqual(['0 freezes', '1 freeze', '2 freezes']);
  });
  it('names the habits a freeze covers', () => {
    expect(namesText(['Workout'])).toBe('Workout');
    expect(namesText(['Workout', 'Read'])).toBe('Workout and Read');
    expect(namesText(['Workout', 'Read', 'Walk', 'Stretch'])).toBe('Workout, Read and 2 more');
  });
  it('words the prompt', () => {
    expect(promptText('2026-12-04', 2)).toBe(
      'Friday had habits left to do. A freeze can cover it. You have 2.',
    );
  });
  it('words the reversed spends for one, two, three and four or more days', () => {
    const head = 'Your freeze balance changed after syncing. ';
    expect(reversedText(['2026-12-01'])).toBe(`${head}One freeze spent on Tue was undone.`);
    expect(reversedText(['2026-12-02', '2026-12-01'])).toBe(
      `${head}Two freezes spent on Tue and Wed were undone.`,
    );
    expect(reversedText(['2026-11-30', '2026-12-01', '2026-12-02'])).toBe(
      `${head}Three freezes spent on Mon, Tue and Wed were undone.`,
    );
    expect(reversedText(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'])).toBe(
      `${head}Freezes spent on 4 days were undone.`,
    );
  });
  it('words a covered day on Results and the area page, oldest first', () => {
    expect(resultsCoveredLine(['2026-12-04'])).toBe('Fri 4 Dec was covered by a freeze.');
    expect(resultsCoveredLine(['2026-12-04', '2026-12-03'])).toBe(
      'Thu 3 Dec and Fri 4 Dec were covered by freezes.',
    );
    expect(resultsCoveredLine(['2026-12-04', '2026-12-02', '2026-12-03'])).toBe(
      'Wed 2 Dec, Thu 3 Dec and Fri 4 Dec were covered by freezes.',
    );
    expect(areaCoveredLine(['2026-12-04'])).toBe(
      'Fri was covered by a freeze, so it isn’t asked this week.',
    );
    expect(areaCoveredLine(['2026-12-03', '2026-12-04'])).toBe(
      'Thu and Fri were covered by freezes, so they aren’t asked this week.',
    );
    expect(areaCoveredLine(['2026-12-02', '2026-12-03', '2026-12-04'])).toBe(
      'Wed, Thu and Fri were covered by freezes, so they aren’t asked this week.',
    );
  });
  it('words an area row and its delete sheet', () => {
    expect(areaSubline(4, 1)).toBe('4 habits · 1 goal');
    expect(areaSubline(2, 0)).toBe('2 habits');
    expect(areaSubline(1, 0)).toBe('1 habit');
    expect(areaSubline(0, 1)).toBe('1 goal');
    expect(areaSubline(0, 0)).toBe('Nothing in it yet');
    const tail =
      ', with no area until you restore it. You can restore it from Recently deleted for 30 days.';
    expect(areaDeleteText(4, 1)).toBe(`Its 4 habits and 1 goal stay${tail}`);
    expect(areaDeleteText(1, 0)).toBe(`Its 1 habit stays${tail}`);
    expect(areaDeleteText(0, 2)).toBe(`Its 2 goals stay${tail}`);
    expect(areaDeleteText(1, 1)).toBe(`Its 1 habit and 1 goal stay${tail}`);
    expect(areaDeleteText(0, 0)).toBe(
      'Nothing is in it. You can restore it from Recently deleted for 30 days.',
    );
  });
  it('names a ring', () => {
    expect(ringName('Health', 80)).toBe('Health 80% this week');
    expect(ringName('Health', null)).toBe('Health, nothing due this week');
  });
});
