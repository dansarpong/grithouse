import { describe, expect, it } from 'vitest';
import source from '../../public/push-sw.js?raw';

type Listener = (event: unknown) => void;

/** The push service worker file run against a fake worker scope: no real push service is involved. */
function scope(windows: { visibilityState: string; url: string }[] = []) {
  const listeners: Record<string, Listener> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const opened: string[] = [];
  const messages: unknown[] = [];
  const focused: number[] = [];
  const clientList = windows.map((w, i) => ({
    ...w,
    postMessage: (m: unknown) => messages.push(m),
    focus: async () => void focused.push(i),
  }));
  const self = {
    location: { origin: 'https://grithouse.test' },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    registration: {
      showNotification: async (title: string, options: Record<string, unknown>) =>
        void shown.push({ title, options }),
    },
    clients: {
      matchAll: async () => clientList,
      openWindow: async (url: string) => void opened.push(url),
    },
  };
  new Function('self', 'URL', source)(self, URL);
  const run = async (type: string, event: Record<string, unknown>) => {
    let work: Promise<unknown> = Promise.resolve();
    listeners[type]!({ ...event, waitUntil: (p: Promise<unknown>) => (work = p) });
    await work;
  };
  const push = (payload: unknown) => run('push', { data: { json: () => payload } });
  return { shown, opened, messages, focused, push, run };
}
const note = {
  kind: 'habit',
  title: 'Workout',
  body: 'After work, 6 pm.',
  tag: 'habit:h1:2026-12-09',
  url: '/?habit=h1',
};

describe('push service worker', () => {
  it('shows the reminder with the house icon, badge, tag and no actions', async () => {
    const s = scope();
    await s.push(note);
    expect(s.shown).toEqual([
      {
        title: 'Workout',
        options: {
          body: 'After work, 6 pm.',
          tag: 'habit:h1:2026-12-09',
          icon: '/icon-192.png',
          badge: '/badge-96.png',
          data: { url: '/?habit=h1' },
        },
      },
    ]);
  });
  it('shows it while a GritHouse tab is visible too (every push shows a notification, #156)', async () => {
    const s = scope([{ visibilityState: 'visible', url: 'https://grithouse.test/' }]);
    await s.push(note);
    expect(s.shown).toHaveLength(1);
  });
  it('shows it when the only tabs are hidden', async () => {
    const s = scope([{ visibilityState: 'hidden', url: 'https://grithouse.test/goals' }]);
    await s.push(note);
    expect(s.shown).toHaveLength(1);
  });
  it('ignores a payload it cannot read, and keeps a tap inside the app', async () => {
    const s = scope();
    await s.push(null);
    await s.run('push', {
      data: {
        json: () => {
          throw new Error('not json');
        },
      },
    });
    await s.push({ title: 5 });
    expect(s.shown).toEqual([]);
    await s.push({ ...note, url: 'https://evil.test/' });
    expect(s.shown[0]!.options.data).toEqual({ url: '/' });
    for (const url of [
      '//evil.test/',
      '/\\evil.test/',
      '/\t/evil.test/',
      '/\n/evil.test/',
      '/\r\\evil.test/',
    ]) {
      const t = scope();
      await t.push({ ...note, url });
      expect(t.shown[0]!.options.data).toEqual({ url: '/' });
    }
    for (const url of [
      '/.//evil.test/',
      '/..//evil.test/',
      '/a/..//evil.test/',
      '/x/..//evil.test/',
      '/%2e//evil.test/',
      'https://grithouse.test//evil.test/',
    ]) {
      const t = scope();
      await t.push({ ...note, url });
      const got = (t.shown[0]!.options.data as { url: string }).url;
      expect(got).toMatch(/^\/(?!\/)/);
      expect(new URL(got, 'https://grithouse.test').origin).toBe('https://grithouse.test');
    }
  });
  it('opens the app on a tap when no tab is open', async () => {
    const s = scope();
    let closed = false;
    await s.run('notificationclick', {
      notification: { close: () => (closed = true), data: { url: '/results' } },
    });
    expect(closed).toBe(true);
    expect(s.opened).toEqual(['/results']);
  });
  it('brings an open tab forward and tells it where to go', async () => {
    const s = scope([{ visibilityState: 'hidden', url: 'https://grithouse.test/goals' }]);
    await s.run('notificationclick', {
      notification: { close: () => {}, data: { url: '/?habit=h1' } },
    });
    expect(s.opened).toEqual([]);
    expect(s.focused).toEqual([0]);
    expect(s.messages).toEqual([{ type: 'gh-open', url: '/?habit=h1' }]);
  });
});
