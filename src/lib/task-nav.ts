import { failureKind } from './habits.svelte';
import { router, type Route } from './router.svelte';
import { ui } from './ui.svelte';

/** Where a task or project closes to: the screen it was opened from, else Tasks. */
export function closeTarget(): Route {
  const last = router.last;
  return last && !last.startsWith('/tasks/') && !last.startsWith('/projects/') ? last : '/tasks';
}

/** The unsaved-notes question (P2-TaskEditorStates 05). Returns true when it was asked. */
export function askToLeave(
  dirty: boolean,
  leave: () => void,
  opener: HTMLElement | null,
  text = 'Your changes to this task’s notes will be lost.',
  keep: () => void = () => {},
): boolean {
  if (!dirty) return false;
  ui.confirm = {
    title: 'Leave without saving?',
    text,
    primary: { label: 'Keep editing', run: keep },
    secondary: { label: 'Leave', run: leave },
  };
  ui.toggle('confirm', opener ?? (document.activeElement as HTMLElement));
  return true;
}

/** The not-saved toast for a delete that failed ("<Name> wasn’t deleted"). */
export function deleteFailed(name: string, e: unknown): void {
  ui.showError(
    `${name} wasn’t deleted`,
    failureKind(e) === 'full'
      ? 'This device is out of storage. Free up some space, then try again.'
      : 'That change wasn’t saved on this device. Try again.',
  );
}

/** The Undo on a delete toast: when the restore isn’t saved, the item is still deleted. */
export function undoDelete(name: string, restore: () => Promise<unknown>): () => void {
  return () => {
    restore().catch((e) => {
      ui.showError(
        `${name} is still deleted`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then restore it.'
          : 'That change wasn’t saved on this device.',
        { label: 'Recently deleted', to: '/settings/deleted' },
      );
    });
  };
}
