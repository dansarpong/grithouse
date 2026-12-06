const KEY = 'gh.pending-email';
const SENT_KEY = 'gh.pending-sent-at';

export function readPendingEmail(storage: Pick<Storage, 'getItem'> = localStorage): string | null {
  try {
    return storage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writePendingEmail(
  email: string,
  storage: Pick<Storage, 'setItem'> = localStorage,
  now: number = Date.now(),
): void {
  storage.setItem(KEY, email);
  storage.setItem(SENT_KEY, String(now));
}

/** When the pending sign-in email was sent, to tell an expired code from a wrong one. */
export function readPendingSentAt(storage: Pick<Storage, 'getItem'> = localStorage): number | null {
  try {
    const at = Number(storage.getItem(SENT_KEY));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch {
    return null;
  }
}

export function clearPendingEmail(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  storage.removeItem(KEY);
  storage.removeItem(SENT_KEY);
}

/** Links and codes last 15 minutes. */
export const PENDING_LIFETIME_MS = 15 * 60 * 1000;

/** True while the pending email is young enough for its link to still work. */
export function isPendingFresh(sentAt: number | null, now: number = Date.now()): boolean {
  return sentAt !== null && now - sentAt >= 0 && now - sentAt < PENDING_LIFETIME_MS;
}
