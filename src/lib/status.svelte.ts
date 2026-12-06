import { pendingCount, type GritDb } from '../db';

export type SyncState = 'saved-locally' | 'syncing' | 'synced' | 'offline';

class Status {
  online = $state(typeof navigator === 'undefined' ? true : navigator.onLine);
  waiting = $state(0);

  /** M1 has no sync yet: everything is saved on the device. */
  get state(): SyncState {
    if (!this.online && this.waiting > 0) return 'offline';
    return 'saved-locally';
  }

  start(db: GritDb | null): () => void {
    const on = () => (this.online = true);
    const off = () => (this.online = false);
    addEventListener('online', on);
    addEventListener('offline', off);
    let stopped = false;
    const refresh = async () => {
      if (!db || stopped) return;
      try {
        const n = await pendingCount(db);
        if (!stopped) this.waiting = n;
      } catch {
        /* database closed while switching accounts */
      }
    };
    void refresh();
    const timer = setInterval(refresh, 5000);
    return () => {
      stopped = true;
      clearInterval(timer);
      removeEventListener('online', on);
      removeEventListener('offline', off);
    };
  }
}

export const status = new Status();
