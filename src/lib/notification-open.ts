import { habits } from './habits.svelte';
import { router } from './router.svelte';
import { ui } from './ui.svelte';

/** Where a tapped reminder points: a habit on Today (`/?habit=<id>`), or a plain path such as /results. */
function open(url: string): void {
  const target = new URL(url, location.origin);
  const habit = target.searchParams.get('habit');
  if (habit) {
    habits.selected = habits.today;
    ui.focusHabit = habit;
    router.go('/');
    return;
  }
  router.go(target.pathname as Parameters<typeof router.go>[0]);
}

/** A reminder opened the app (its address), or the service worker tells an open tab where to go. */
export function listenForReminderTaps(): void {
  const params = new URLSearchParams(location.search);
  const habit = params.get('habit');
  if (habit) {
    ui.focusHabit = habit;
    history.replaceState(null, '', '/');
  }
  navigator.serviceWorker?.addEventListener('message', (e: MessageEvent) => {
    if (e.data?.type === 'gh-open' && typeof e.data.url === 'string') open(e.data.url);
  });
}
