import { router } from './router.svelte';
import { ui } from './ui.svelte';
import { EDITOR_ROUTE, updateMoment } from './update-rules';

const CHECK_MS = 5_000;

/**
 * A new version is installed and in charge (P1-UpdateStates, #97). The page reloads for it only
 * when nothing is at risk: no editor, sheet or panel open and no field focused, and then only
 * when the tab is hidden or Today has had no input for a minute. Nothing is announced; after a
 * day of waiting Today shows a banner with Update.
 */
class Update {
  waiting = $state(false);
  banner = $state(false);
  private since = 0;
  private lastInput = Date.now();
  private timer: ReturnType<typeof setInterval> | undefined;
  private reloading = false;

  constructor() {
    if (typeof document === 'undefined') return;
    const input = () => (this.lastInput = Date.now());
    for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart'])
      addEventListener(type, input, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.check());
  }

  /** The service worker took over: wait for a quiet moment. */
  ready(): void {
    if (this.waiting) return;
    this.waiting = true;
    this.since = Date.now();
    this.timer = setInterval(() => this.check(), CHECK_MS);
    this.check();
  }

  /** Update, from the banner: a choice, so it reloads at once. */
  now(): void {
    this.reload();
  }

  /** Whether a reload would lose or interrupt something. */
  private atRisk(): boolean {
    const a = document.activeElement;
    const typing = a instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
    return (
      typing ||
      (a as HTMLElement | null)?.isContentEditable === true ||
      !!ui.loadFailed ||
      !!ui.levelUp ||
      !!ui.levelUpWait ||
      ui.panel !== null ||
      ui.capture ||
      ui.taskPanel !== null ||
      ui.edited ||
      EDITOR_ROUTE.test(router.route)
    );
  }

  check(): void {
    if (!this.waiting || this.reloading) return;
    const moment = updateMoment({
      atRisk: this.atRisk(),
      hidden: document.visibilityState === 'hidden',
      onToday: router.route === '/',
      idleMs: Date.now() - this.lastInput,
      waitedMs: Date.now() - this.since,
    });
    if (moment === 'reload') this.reload();
    else if (moment === 'banner') this.banner = true;
  }

  private reload(): void {
    this.reloading = true;
    clearInterval(this.timer);
    location.reload();
  }
}

export const update = new Update();
