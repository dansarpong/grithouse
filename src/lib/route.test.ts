import { describe, expect, it } from 'vitest';
import { routeOf } from './route';

describe('routeOf', () => {
  it('maps paths that show Today to the root', () => {
    for (const p of ['/', '', '/index.html', '/nowhere', '//']) expect(routeOf(p)).toBe('/');
  });
  it('keeps known routes, with or without a trailing slash', () => {
    expect(routeOf('/results/')).toBe('/results');
    expect(routeOf('/goals/abc/edit')).toBe('/goals/abc/edit');
    expect(routeOf('/habits/new')).toBe('/habits/new');
    expect(routeOf('/tasks/abc')).toBe('/tasks/abc');
    expect(routeOf('/projects/abc/edit')).toBe('/projects/abc/edit');
    expect(routeOf('/projects/new')).toBe('/projects/new');
  });
});
