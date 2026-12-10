import { describe, expect, it } from 'vitest';
import { notificationFor } from './notification';
import type { HabitRow, SubscriptionRow } from './sweep';

const habit = (over: Partial<HabitRow> = {}): HabitRow => ({
  id: 'h1',
  user_id: 'u1',
  name: 'Workout',
  kind: 'yes_no',
  when_cue: 'After work, 6 pm',
  reminder_time: '18:00',
  reminder_enabled: true,
  archived: false,
  deleted_at: null,
  ...over,
});
const sub = {} as SubscriptionRow;
const r = { kind: 'habit', refId: 'h1', localDate: '2026-12-09' } as const;

describe('notificationFor', () => {
  it('titles a habit reminder with its name and the cue with a full stop', () => {
    expect(notificationFor(r, habit(), sub)?.payload).toEqual({
      kind: 'habit',
      title: 'Workout',
      body: 'After work, 6 pm.',
      tag: 'habit:h1:2026-12-09',
      url: '/?habit=h1',
    });
  });
  it('does not double a full stop and says Due today without a cue', () => {
    expect(notificationFor(r, habit({ when_cue: 'In bed.' }), sub)?.payload).toMatchObject({
      body: 'In bed.',
    });
    for (const when_cue of [null, '  ', ''])
      expect(notificationFor(r, habit({ when_cue }), sub)?.payload).toMatchObject({
        body: 'Due today.',
      });
  });
  it('sends the Sunday text and opens Results', () => {
    expect(
      notificationFor({ kind: 'sunday', refId: 'sunday', localDate: '2026-12-06' }, null, sub),
    ).toMatchObject({
      payload: {
        title: 'Your week is ready to review.',
        body: 'See how each habit did this week.',
        url: '/results',
      },
    });
  });
  it('sends nothing for a habit that is gone', () => {
    expect(notificationFor(r, null, sub)).toBeNull();
  });
});
