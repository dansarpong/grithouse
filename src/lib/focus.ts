let pending = false;

/** The phone and laptop layouts each carry an h1; the hidden one can't take focus. */
function focusHeading(): boolean {
  const visible = [...document.querySelectorAll<HTMLElement>('h1')].find(
    (h) => h.getClientRects().length > 0,
  );
  if (!visible) return false;
  visible.focus();
  pending = false;
  return true;
}

/** After a screen change focus moves to its h1; a screen that is still loading takes it once it mounts. */
export function focusNewScreen(): void {
  pending = true;
  focusHeading();
}

export function focusIfPending(): void {
  if (pending) focusHeading();
}
