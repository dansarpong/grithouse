import { liveQuery } from 'dexie';
import { pendingCount, type GritDb } from '../db';
import type { SyncEngine, SyncSnapshot } from '../sync/engine';
import { isPhone } from './device-label';
import { syncView, type SyncView } from './sync-view';

class Status {
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  /** Changes saved on this device and not yet in the account. */
  waiting = $state(0);
  /** ISO time of the last sync that went through; null if this device never synced. */
  lastSyncedAt = $state<string | null>(null);
  running = $state(false);
  quarantined = $state(0);
  failure = $state<SyncSnapshot['failure']>(null);
  retryAt = $state<number | null>(null);
  /** The sync engine's file couldn't be loaded, after a retry and a reload (#226). */
  engineFailed = $state(false);
  retryEngine: (() => Promise<void>) | null = null;

  /** The pill, the sheet and the Settings row all read this one view. */
  view(email: string, now = Date.now()): SyncView {
    return syncView({
      online: this.online,
      waiting: this.waiting,
      running: this.running,
      lastSyncedAt: this.lastSyncedAt,
      quarantined: this.quarantined,
      failure: this.failure,
      retryAt: this.retryAt,
      engineFailed: this.engineFailed,
      phone: isPhone(),
      email,
      now,
    });
  }

  start(db: GritDb | null, engine: SyncEngine | null): () => void {
    const on = () => (this.online = true);
    const off = () => (this.online = false);
    this.online = navigator.onLine;
    addEventListener('online', on);
    addEventListener('offline', off);
    let stopped = false;
    const reset = () => {
      this.waiting = 0;
      this.lastSyncedAt = null;
      this.running = false;
      this.quarantined = 0;
      this.failure = null;
      this.retryAt = null;
    };
    reset();
    const subs: { unsubscribe(): void }[] = [];
    if (db) {
      // Every tab sees the count change, whichever tab wrote.
      subs.push(
        liveQuery(() => pendingCount(db)).subscribe({
          next: (n) => {
            if (!stopped) this.waiting = n;
          },
          error: () => undefined,
        }),
      );
    }
    const unsubscribe = engine?.subscribe((s) => {
      if (stopped) return;
      this.running = s.running;
      this.lastSyncedAt = s.lastSyncedAt;
      this.quarantined = s.quarantined;
      this.failure = s.failure;
      this.retryAt = s.retryAt;
    });
    return () => {
      stopped = true;
      unsubscribe?.();
      for (const s of subs) s.unsubscribe();
      removeEventListener('online', on);
      removeEventListener('offline', off);
      reset();
    };
  }
}

export const status = new Status();
