const KEY = 'gh.chunk-reload';
const FRESH_MS = 30_000;
let reloading = false;

/** A screen's file is gone (a deploy replaced it) or didn't arrive: reload once to fetch the new build. True when a reload is under way. */
export function reloadOnce(key: string): boolean {
  if (reloading) return true;
  try {
    if (!navigator.onLine) return false;
    // A copied tab inherits the guard, so only a recent one counts.
    if (Date.now() - Number((sessionStorage.getItem(KEY) ?? '0').split('|')[0]) < FRESH_MS)
      return false;
    sessionStorage.setItem(KEY, `${Date.now()}|${key}`);
  } catch {
    return false;
  }
  reloading = true;
  location.reload();
  return true;
}

/** Only the chunk that failed clears the guard: another one loading says nothing about it. */
export function chunkLoaded(key: string): void {
  if (reloading) return;
  try {
    if (sessionStorage.getItem(KEY)?.split('|')[1] === key) sessionStorage.removeItem(KEY);
  } catch {
    /* storage is blocked */
  }
}

/** Try again: a tap is a deliberate reload. Given the key of the screen that failed, it stamps the guard (the next good load of it clears it), so a file that is still missing shows the state after this one reload; a sheet passes none. */
export function retry(key?: string): void {
  reloading = true;
  try {
    if (key !== undefined) sessionStorage.setItem(KEY, `${Date.now()}|${key}`);
  } catch {
    /* storage is blocked */
  }
  location.reload();
}

/** The file a failed dynamic import named, when the browser's message has it (Safari's doesn't). */
export const failedUrlOf = (e: unknown): string | undefined =>
  /https?:\/\/[^\s"')]+\.js/.exec(String((e as Error | undefined)?.message))?.[0];

/** Import again after a failure: under a fresh URL, because a browser can remember a failed import; the plain import when the message has no URL. */
export function importAgain<T>(load: () => Promise<T>, e: unknown): Promise<T> {
  const url = failedUrlOf(e);
  // Bypassing Vite's preload wrapper skips CSS preloads: fine while lazy chunks have no CSS of their own.
  return url ? import(/* @vite-ignore */ `${url}?retry=${Date.now()}`) : load();
}
