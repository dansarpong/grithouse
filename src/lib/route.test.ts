import { describe, expect, it } from 'vitest';
import { idsOf, routeOf } from './route';

describe('routeOf', () => {
  it('maps the root and /index.html to Today', () => {
    for (const p of ['/', '', '/index.html', '//']) expect(routeOf(p)).toBe('/');
  });
  it('sends any other unknown address to not found', () => {
    for (const p of ['/nowhere', '/foo', '/goals/x/y', '/goals/x/edit/z', '/tasks/a/b'])
      expect(routeOf(p)).toBe('/not-found');
  });
  it('keeps known routes, with or without a trailing slash', () => {
    expect(routeOf('/results/')).toBe('/results');
    expect(routeOf('/goals/abc/edit')).toBe('/goals/abc/edit');
    expect(routeOf('/habits/new')).toBe('/habits/new');
    expect(routeOf('/tasks/abc')).toBe('/tasks/abc');
    expect(routeOf('/projects/abc/edit')).toBe('/projects/abc/edit');
    expect(routeOf('/projects/new')).toBe('/projects/new');
    expect(routeOf('/journal/abc/review')).toBe('/journal/abc/review');
    expect(routeOf('/settings/journal/change')).toBe('/settings/journal/change');
    expect(routeOf('/more')).toBe('/more');
    expect(routeOf('/appearance')).toBe('/appearance');
    expect(routeOf('/lists/reading/')).toBe('/lists/reading');
    expect(routeOf('/lists/ideas/abc')).toBe('/lists/ideas/abc');
  });

  it('sends an unknown list or a deeper list address to not found', () => {
    for (const p of ['/lists', '/lists/books', '/lists/reading/a/b'])
      expect(routeOf(p)).toBe('/not-found');
  });

  it('reads the ids a route carries', () => {
    expect(idsOf('/habits/h1')).toMatchObject({ habitId: 'h1' });
    expect(idsOf('/habits/new').habitId).toBeNull();
    expect(idsOf('/goals/g1/edit')).toMatchObject({ goalId: 'g1', goalEditing: true });
    expect(idsOf('/projects/p1')).toMatchObject({ projectId: 'p1', projectEditing: false });
    expect(idsOf('/tasks/t1').taskId).toBe('t1');
    expect(idsOf('/journal/j1')).toMatchObject({ journalId: 'j1', journalReviewing: false });
    expect(idsOf('/journal/j1/review')).toMatchObject({ journalId: 'j1', journalReviewing: true });
    expect(idsOf('/journal/new').journalId).toBe('new');
    expect(idsOf('/journal/forgot').journalId).toBeNull();
    expect(idsOf('/journal').journalId).toBeNull();
  });
});
