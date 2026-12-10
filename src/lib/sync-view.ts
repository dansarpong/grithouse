import type { SyncSnapshot } from '../sync/engine';

export type SyncState = 'saved-locally' | 'syncing' | 'synced' | 'offline';
export type SyncIcon = 'phone' | 'laptop' | 'sync' | 'cloud' | 'cloud-off';

export interface SyncInput {
  online: boolean;
  /** Changes saved on this device and not yet in the account. */
  waiting: number;
  running: boolean;
  lastSyncedAt: string | null;
  quarantined: number;
  failure: SyncSnapshot['failure'];
  retryAt: number | null;
  engineFailed?: boolean;
  phone: boolean;
  email: string;
  now: number;
}

export interface SyncView {
  state: SyncState;
  icon: SyncIcon;
  /** The pill's words, which the Settings row's sub-line repeats. */
  pill: string;
  title: string;
  body: string;
  facts: [label: string, value: string][];
  /** Settings › Sync, right-hand value. */
  lastSynced: string;
}

const plural = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;

/**
 * The pill's state (P1-SyncStates, P1-SyncEdgeStates). Offline wins over everything, said with a
 * count only when something waits. Syncing is the first sync of a device, or changes on their
 * way. Synced is everything in the account. Anything else, a sync that keeps failing included,
 * reads "Saved on this phone", and the sheet says why.
 */
export function syncState(i: SyncInput): SyncState {
  if (!i.online) return 'offline';
  if (i.engineFailed) return 'saved-locally';
  if (i.running && (i.waiting > 0 || !i.lastSyncedAt)) return 'syncing';
  if (!i.lastSyncedAt && i.failure === null) return 'syncing';
  if (i.waiting === 0 && i.lastSyncedAt) return 'synced';
  return 'saved-locally';
}

/** "Just now", "N min ago" under an hour, then "Sat 5 Dec, 21:40". */
export function lastSyncedText(iso: string | null, now: number): string {
  if (!iso) return 'Not yet';
  const ms = now - new Date(iso).getTime();
  if (ms < 60_000) return 'Just now';
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)} min ago`;
  const d = new Date(iso);
  const date = d
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
    .replace(',', '');
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${date}, ${time}`;
}

/** "In 30 s", "In 2 min": the wait before the next background try. */
export function nextTryText(retryAt: number, now: number): string {
  const s = Math.max(1, Math.ceil((retryAt - now) / 1000));
  return s < 60 ? `In ${s} s` : `In ${Math.ceil(s / 60)} min`;
}

export function syncView(i: SyncInput): SyncView {
  const state = syncState(i);
  const thing = i.phone ? 'phone' : 'device';
  const home = i.phone ? 'phone' : 'laptop';
  const last = lastSyncedText(i.lastSyncedAt, i.now);
  const lastFact: [string, string] = ['Last synced', last];
  const waitingFact: [string, string] = ['Waiting to sync', plural(i.waiting)];
  const firstSync = !i.lastSyncedAt;

  if (state === 'offline') {
    const pill = i.waiting > 0 ? `Offline · ${i.waiting} waiting` : 'Offline';
    if (i.waiting > 0)
      return {
        state,
        icon: 'cloud-off',
        pill,
        title: 'Offline',
        body: `Keep ticking as usual. Your changes are saved on this ${thing} and will sync the next time it’s online. Nothing is lost.`,
        facts: [waitingFact, lastFact],
        lastSynced: last,
      };
    return {
      state,
      icon: 'cloud-off',
      pill,
      title: 'Offline',
      body: firstSync
        ? 'Your account will copy here the next time this device is online.'
        : 'This device is offline. Anything you log is saved here and syncs the next time it’s online.',
      facts: [lastFact],
      lastSynced: last,
    };
  }

  if (state === 'syncing') {
    if (firstSync)
      return {
        state,
        icon: 'sync',
        pill: 'Syncing',
        title: 'Syncing',
        body: 'Copying everything from your account to this device for the first time. You can use the app meanwhile.',
        facts: i.waiting > 0 ? [['Sending', plural(i.waiting)], lastFact] : [lastFact],
        lastSynced: last,
      };
    return {
      state,
      icon: 'sync',
      pill: 'Syncing',
      title: 'Syncing',
      body: 'Copying your changes to your account. Keep using the app; nothing waits on this.',
      facts: [['Sending', plural(i.waiting)], lastFact],
      lastSynced: last,
    };
  }

  if (state === 'synced') {
    if (i.quarantined > 0) {
      const n = i.quarantined;
      return {
        state,
        icon: 'cloud',
        pill: `Synced · ${n} not sent`,
        title: `Synced, except ${plural(n)}`,
        body:
          n === 1
            ? '1 change couldn’t be sent to your account. It’s kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries it again after each update.'
            : `${n} changes couldn’t be sent to your account. They’re kept on this device and everything else is synced. This is almost always a fault on our side, and GritHouse tries them again after each update.`,
        facts: [['Not sent', plural(n)], lastFact],
        lastSynced: last,
      };
    }
    return {
      state,
      icon: 'cloud',
      pill: 'Synced',
      title: 'Synced',
      body: `This ${thing} and your account match. Changes from your other devices show up within a few minutes while GritHouse is open, and as soon as you open it.`,
      facts: [lastFact, ['Signed in as', i.email]],
      lastSynced: last,
    };
  }

  const pill = `Saved on this ${thing}`;
  const base = { state, icon: home as SyncIcon, pill, title: pill, lastSynced: last };
  const facts = (...more: [string, string][]): [string, string][] => [
    ...(i.waiting > 0 ? [waitingFact] : []),
    ...more,
    lastFact,
  ];
  if (i.failure === 'hlc')
    return {
      ...base,
      body: `This ${thing}’s clock is more than a day off, so your account can’t take its changes yet. Set the date and time to automatic in the ${thing}’s settings. Everything is saved here meanwhile.`,
      facts: facts(),
    };
  if (i.failure !== null)
    return {
      ...base,
      body: 'Everything is saved here. Your account isn’t answering right now, so GritHouse will try again on its own.',
      facts: facts(
        ...(i.retryAt ? [['Next try', nextTryText(i.retryAt, i.now)] as [string, string]] : []),
      ),
    };
  return {
    ...base,
    body: 'Everything you log is saved here first, so it’s instant and works offline. It copies to your account in the background.',
    facts: facts(),
  };
}

/** "You were signed out. 3 changes are saved on this device and will sync after you sign in as <address>." */
export function signedOutText(
  waiting: number,
  email: string,
): { before: string; email: string; after: string } {
  return {
    before: `You were signed out. ${plural(waiting)} ${waiting === 1 ? 'is' : 'are'} saved on this device and will sync after you sign in as `,
    email,
    after: '.',
  };
}
