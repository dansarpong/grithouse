const KEY = 'gh.chunk-reload';

/** A screen's file is gone (a deploy replaced it) or didn't arrive: reload once to fetch the new build. */
export function reloadOnce(): void {
  try {
    if (!navigator.onLine || sessionStorage.getItem(KEY)) return;
    sessionStorage.setItem(KEY, '1');
    location.reload();
  } catch {
    /* storage is blocked: no guard to keep, so no reload either */
  }
}

export function chunkLoaded(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
}
