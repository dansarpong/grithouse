const KEY = 'gh.chunk-reload';
const FRESH_MS = 30_000;
let reloading = false;

/** A screen's file is gone (a deploy replaced it) or didn't arrive: reload once to fetch the new build. True when a reload is under way. */
export function reloadOnce(): boolean {
  if (reloading) return true;
  try {
    if (!navigator.onLine) return false;
    // A copied tab inherits the guard, so only a recent one counts.
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < FRESH_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    return false;
  }
  reloading = true;
  location.reload();
  return true;
}

export function chunkLoaded(): void {
  if (reloading) return;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
}

/** Try again: a tap is a deliberate reload, so the guard starts over. */
export function retry(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
  location.reload();
}
