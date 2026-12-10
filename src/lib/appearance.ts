import type { Prefs } from '../core/prefs';
import { parsePrefs } from '../core/prefs';

/** What this device last saw of the account's preferences: the first paint reads it before any data opens. */
export const APPEARANCE_KEY = 'gh.appearance';

const LIGHT = '#F4F2EE';
const DARK = '#141412';

interface Cached {
  prefs: Record<string, unknown>;
  hub: string | null;
}

export function readCache(): { prefs: Prefs; hub: string | null } {
  try {
    const c = JSON.parse(localStorage.getItem(APPEARANCE_KEY) ?? 'null') as Cached | null;
    return {
      prefs: parsePrefs(c && typeof c === 'object' ? c.prefs : null),
      hub: typeof c?.hub === 'string' ? c.hub : null,
    };
  } catch {
    return { prefs: parsePrefs(null), hub: null };
  }
}

export function writeCache(prefs: Record<string, unknown>, hub: string | null): void {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify({ prefs, hub }));
  } catch {
    /* storage full or blocked: the next open uses the defaults until the data loads */
  }
}

const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;

/** Set `data-theme`, `data-accent`, `data-spacing` and the browser's theme colour. */
export function applyAppearance(p: Pick<Prefs, 'theme' | 'accent' | 'spacing'>): void {
  const root = document.documentElement;
  const isDark = p.theme === 'dark' || (p.theme === 'match' && dark());
  if (isDark) root.setAttribute('data-theme', 'dark');
  else root.removeAttribute('data-theme');
  if (p.accent === 'red') root.removeAttribute('data-accent');
  else root.setAttribute('data-accent', p.accent);
  if (p.spacing === 'compact') root.setAttribute('data-spacing', 'compact');
  else root.removeAttribute('data-spacing');
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((m, i) => {
    if (p.theme === 'match') {
      m.setAttribute('media', `(prefers-color-scheme: ${i === 0 ? 'light' : 'dark'})`);
      m.setAttribute('content', i === 0 ? LIGHT : DARK);
    } else {
      m.removeAttribute('media');
      m.setAttribute('content', p.theme === 'dark' ? DARK : LIGHT);
    }
  });
}

/** "Match phone" follows the phone while the page is open: calls `again` whenever it changes. */
export function watchPhoneTheme(again: () => void): () => void {
  const q = matchMedia('(prefers-color-scheme: dark)');
  q.addEventListener('change', again);
  return () => q.removeEventListener('change', again);
}

/** "light now" or "dark now": the line under Match phone. */
export const phoneNow = (): 'light' | 'dark' => (dark() ? 'dark' : 'light');
