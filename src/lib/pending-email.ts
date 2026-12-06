const KEY = 'gh.pending-email';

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
): void {
  storage.setItem(KEY, email);
}

export function clearPendingEmail(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  storage.removeItem(KEY);
}
