let pending = false;
let observer: MutationObserver | undefined;
let stop: ReturnType<typeof setTimeout> | undefined;

/** The phone and laptop layouts each carry an h1; the hidden one can't take focus. */
function focusHeading(): boolean {
  const visible = [...document.querySelectorAll<HTMLElement>('h1')].find(
    (h) => h.getClientRects().length > 0 && !h.closest('[data-wait]'),
  );
  if (!visible) return false;
  // The user moved focus on to something still on screen: leave it. A removed control (the link
  // or button that opened this screen) or the nav link they pressed doesn't count.
  const active = document.activeElement;
  if (active && active !== document.body && active !== visible && !active.closest('nav')) {
    pending = false;
    return true;
  }
  visible.focus();
  pending = false;
  return true;
}

function stopWatching() {
  observer?.disconnect();
  clearTimeout(stop);
  observer = undefined;
}

/**
 * After a screen change focus moves to its h1. A screen that is still loading (a lazy chunk, or
 * data it waits for) takes focus when its heading first appears, for up to 3 seconds.
 */
export function focusNewScreen(): void {
  stopWatching();
  pending = true;
  if (focusHeading()) return;
  observer = new MutationObserver(() => {
    if (focusHeading()) stopWatching();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  stop = setTimeout(() => {
    stopWatching();
    pending = false;
  }, 3000);
}

export function focusIfPending(): void {
  if (pending && focusHeading()) stopWatching();
}
