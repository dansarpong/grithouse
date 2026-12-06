export interface Identity {
  id: string;
  email: string;
}

const KEY = 'gh.identity';

/**
 * The last signed-in account, kept on the device so the app opens offline with
 * its local data even when the network session can't be refreshed.
 */
export function readIdentity(storage: Pick<Storage, 'getItem'> = localStorage): Identity | null {
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Identity>;
    return typeof v.id === 'string' && typeof v.email === 'string'
      ? { id: v.id, email: v.email }
      : null;
  } catch {
    return null;
  }
}

export function writeIdentity(
  identity: Identity,
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  storage.setItem(KEY, JSON.stringify(identity));
}

export function clearIdentity(storage: Pick<Storage, 'removeItem'> = localStorage): void {
  storage.removeItem(KEY);
}
