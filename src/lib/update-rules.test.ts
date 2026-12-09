import { describe, expect, it } from 'vitest';
import {
  BANNER_AFTER_MS,
  EDITOR_ROUTE,
  IDLE_MS,
  updateMoment,
  type UpdateState,
} from './update-rules';

const quiet: UpdateState = { atRisk: false, hidden: false, onToday: true, idleMs: 0, waitedMs: 0 };

describe('updateMoment', () => {
  it('waits while Today is in use, and nothing is announced yet', () => {
    expect(updateMoment({ ...quiet, idleMs: IDLE_MS - 1 })).toBe('wait');
  });
  it('reloads when Today has had no input for 60 s', () => {
    expect(updateMoment({ ...quiet, idleMs: IDLE_MS })).toBe('reload');
  });
  it('reloads when the tab is hidden', () => {
    expect(updateMoment({ ...quiet, hidden: true, onToday: false })).toBe('reload');
  });
  it('does not reload another screen that is only idle', () => {
    expect(updateMoment({ ...quiet, onToday: false, idleMs: IDLE_MS * 10 })).toBe('wait');
  });
  it('never reloads with an editor, sheet, panel or focused field open', () => {
    expect(updateMoment({ ...quiet, atRisk: true, hidden: true, idleMs: IDLE_MS })).toBe('wait');
  });
  it('asks with a banner after 24 hours without a quiet moment', () => {
    expect(updateMoment({ ...quiet, waitedMs: BANNER_AFTER_MS - 1 })).toBe('wait');
    expect(updateMoment({ ...quiet, waitedMs: BANNER_AFTER_MS })).toBe('banner');
    expect(updateMoment({ ...quiet, atRisk: true, hidden: true, waitedMs: BANNER_AFTER_MS })).toBe(
      'banner',
    );
  });
});

describe('EDITOR_ROUTE', () => {
  it('matches the editors and the task screen, not the lists', () => {
    for (const r of [
      '/habits/new',
      '/habits/h1',
      '/goals/new',
      '/goals/g1/edit',
      '/projects/p1/edit',
      '/tasks/t1',
    ])
      expect(EDITOR_ROUTE.test(r), r).toBe(true);
    for (const r of ['/', '/habits', '/goals', '/goals/g1', '/tasks', '/settings'])
      expect(EDITOR_ROUTE.test(r), r).toBe(false);
  });
});
