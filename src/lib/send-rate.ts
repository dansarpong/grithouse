const KEY = 'gh.link-sent';

/** The server's own limit between two emails to one address (`max_frequency`). */
export const SEND_INTERVAL_SECONDS = 60;

type Store = Pick<Storage, 'getItem' | 'setItem'>;

function read(storage: Store, now: number): Record<string, number> {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const kept: Record<string, number> = {};
    for (const [email, at] of Object.entries(raw)) {
      if (typeof at === 'number' && now - at < SEND_INTERVAL_SECONDS * 1000) kept[email] = at;
    }
    return kept;
  } catch {
    return {};
  }
}

/**
 * Seconds before another link may be asked for this address, 0 when it may. The server
 * answers 429 only for an address with an account, so waiting on the client for every
 * address keeps known and unknown addresses looking the same in this browser's UI only
 * (the raw API differs).
 */
export function secondsUntilNextSend(
  email: string,
  now: number = Date.now(),
  storage: Store = localStorage,
): number {
  const at = read(storage, now)[email.trim().toLowerCase()];
  return at === undefined ? 0 : Math.ceil((SEND_INTERVAL_SECONDS * 1000 - (now - at)) / 1000);
}

export function recordSend(
  email: string,
  now: number = Date.now(),
  storage: Store = localStorage,
): void {
  const sent = read(storage, now);
  sent[email.trim().toLowerCase()] = now;
  try {
    storage.setItem(KEY, JSON.stringify(sent));
  } catch {
    /* storage full or blocked: the server's own limit still applies */
  }
}
