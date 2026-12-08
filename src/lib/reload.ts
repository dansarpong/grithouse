const KEY = 'gh.chunk-reload';
const FRESH_MS = 30_000;
let reloading = false;

/** A screen's file is gone (a deploy replaced it) or didn't arrive: reload once to fetch the new build. */
export function reloadOnce(): void {
  try {
    if (reloading || !navigator.onLine) return;
    // A copied tab inherits the guard, so only a recent one counts.
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < FRESH_MS) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    reloading = true;
    location.reload();
  } catch {
    /* storage is blocked: no guard to keep, so no reload either */
  }
}

export function chunkLoaded(): void {
  if (reloading) return;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
}
