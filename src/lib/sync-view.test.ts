import { describe, expect, it } from 'vitest';
import {
  lastSyncedText,
  nextTryText,
  signedOutText,
  syncState,
  syncView,
  type SyncInput,
} from './sync-view';

const NOW = Date.parse('2026-12-06T10:00:00Z');
const base: SyncInput = {
  online: true,
  waiting: 0,
  running: false,
  lastSyncedAt: new Date(NOW - 120_000).toISOString(),
  quarantined: 0,
  failure: null,
  retryAt: null,
  phone: true,
  email: 'you@example.com',
  now: NOW,
};
const v = (over: Partial<SyncInput> = {}) => syncView({ ...base, ...over });

describe('pill states', () => {
  it('Synced when everything is in the account', () => {
    expect(v()).toMatchObject({ state: 'synced', pill: 'Synced', icon: 'cloud', title: 'Synced' });
  });

  it('Saved on this phone with changes waiting, and device off phones', () => {
    expect(v({ waiting: 2 })).toMatchObject({
      state: 'saved-locally',
      pill: 'Saved on this phone',
      icon: 'phone',
    });
    expect(v({ waiting: 2, phone: false })).toMatchObject({
      pill: 'Saved on this device',
      icon: 'laptop',
    });
  });

  it('Syncing while changes are on their way, and for the first sync', () => {
    expect(v({ waiting: 2, running: true }).pill).toBe('Syncing');
    expect(v({ lastSyncedAt: null }).pill).toBe('Syncing');
    expect(v({ lastSyncedAt: null, running: true }).pill).toBe('Syncing');
  });

  it('a quiet pull is not "Syncing"', () => {
    expect(v({ running: true }).pill).toBe('Synced');
  });

  it('Offline with a count only when something waits', () => {
    expect(v({ online: false, waiting: 3 }).pill).toBe('Offline · 3 waiting');
    expect(v({ online: false }).pill).toBe('Offline');
  });

  it('Synced with changes the server refused', () => {
    expect(v({ quarantined: 2 })).toMatchObject({
      pill: 'Synced · 2 not sent',
      title: 'Synced, except 2 changes',
    });
  });

  it('retrying and a wrong clock keep "Saved on this phone"', () => {
    expect(v({ waiting: 3, failure: 'network' }).pill).toBe('Saved on this phone');
    expect(v({ waiting: 3, failure: 'hlc' }).pill).toBe('Saved on this phone');
  });

  it('a first sync that keeps failing is Saved on this phone', () => {
    expect(syncState({ ...base, lastSyncedAt: null, failure: 'network' })).toBe('saved-locally');
  });
});

describe('the sheet', () => {
  it('Saved: waiting and last synced', () => {
    expect(v({ waiting: 2 }).facts).toEqual([
      ['Waiting to sync', '2 changes'],
      ['Last synced', '2 min ago'],
    ]);
    expect(v({ waiting: 1 }).facts[0]).toEqual(['Waiting to sync', '1 change']);
  });

  it('Syncing: sending and last synced', () => {
    const view = v({ waiting: 2, running: true });
    expect(view.body).toBe(
      'Copying your changes to your account. Keep using the app; nothing waits on this.',
    );
    expect(view.facts).toEqual([
      ['Sending', '2 changes'],
      ['Last synced', '2 min ago'],
    ]);
  });

  it('first sync says so and leaves out facts with nothing to say', () => {
    const view = v({ lastSyncedAt: null });
    expect(view.body).toBe(
      'Copying everything from your account to this device for the first time. You can use the app meanwhile.',
    );
    expect(view.facts).toEqual([['Last synced', 'Not yet']]);
  });

  it('Synced: last synced and who is signed in', () => {
    const view = v();
    expect(view.body).toBe(
      'This phone and your account match. Changes from your other devices show up within a few minutes while GritHouse is open, and as soon as you open it.',
    );
    expect(view.facts).toEqual([
      ['Last synced', '2 min ago'],
      ['Signed in as', 'you@example.com'],
    ]);
    expect(v({ phone: false }).body).toContain('This device and your account match.');
  });

  it('Offline with and without changes waiting, and before the first sync', () => {
    expect(v({ online: false, waiting: 3 }).body).toBe(
      'Keep ticking as usual. Your changes are saved on this phone and will sync the next time it’s online. Nothing is lost.',
    );
    expect(v({ online: false }).body).toBe(
      'This device is offline. Anything you log is saved here and syncs the next time it’s online.',
    );
    expect(v({ online: false, lastSyncedAt: null })).toMatchObject({
      body: 'Your account will copy here the next time this device is online.',
      facts: [['Last synced', 'Not yet']],
    });
  });

  it('retrying shows the next try', () => {
    const view = v({ waiting: 3, failure: 'transient', retryAt: NOW + 110_000 });
    expect(view.body).toBe(
      'Everything is saved here. Your account isn’t answering right now, so GritHouse will try again on its own.',
    );
    expect(view.facts).toEqual([
      ['Waiting to sync', '3 changes'],
      ['Next try', 'In 2 min'],
      ['Last synced', '2 min ago'],
    ]);
  });

  it('a wrong clock names the clock and the fix, and says "device" off phones', () => {
    expect(v({ waiting: 3, failure: 'hlc' }).body).toBe(
      'This phone’s clock is more than a day off, so your account can’t take its changes yet. Set the date and time to automatic in the phone’s settings. Everything is saved here meanwhile.',
    );
    expect(v({ waiting: 3, failure: 'hlc', phone: false }).body).toContain('This device’s clock');
  });

  it('refused changes: not sent and last synced, singular for one', () => {
    const two = v({ quarantined: 2 });
    expect(two.facts).toEqual([
      ['Not sent', '2 changes'],
      ['Last synced', '2 min ago'],
    ]);
    expect(two.body).toBe(
      '2 changes couldn’t be sent to your account. They’re kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries them again after each update.',
    );
    expect(v({ quarantined: 1 }).title).toBe('Synced, except 1 change');
  });
});

describe('times', () => {
  it('last synced', () => {
    expect(lastSyncedText(null, NOW)).toBe('Not yet');
    expect(lastSyncedText(new Date(NOW - 20_000).toISOString(), NOW)).toBe('Just now');
    expect(lastSyncedText(new Date(NOW - 5 * 60_000).toISOString(), NOW)).toBe('5 min ago');
    expect(lastSyncedText(new Date(NOW - 61 * 60_000).toISOString(), NOW)).toMatch(
      /^\w{3} \d{1,2} Dec, \d{2}:\d{2}$/,
    );
  });

  it('next try', () => {
    expect(nextTryText(NOW + 30_000, NOW)).toBe('In 30 s');
    expect(nextTryText(NOW + 59_000, NOW)).toBe('In 59 s');
    expect(nextTryText(NOW + 61_000, NOW)).toBe('In 2 min');
    expect(nextTryText(NOW - 5, NOW)).toBe('In 1 s');
  });
});

describe('signed out with changes waiting', () => {
  it('reads as one sentence with the address', () => {
    const t = signedOutText(3, 'you@example.com');
    expect(t.before + t.email + t.after).toBe(
      'You were signed out. 3 changes are saved on this device and will sync after you sign in as you@example.com.',
    );
    const one = signedOutText(1, 'a@b.test');
    expect(one.before).toContain('1 change is saved');
  });
});
