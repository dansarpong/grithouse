let started = false;

/**
 * Fetches the screens that load on demand once the browser is idle after Today is up, so they open
 * at once and work offline even before the service worker has taken over (the first visit).
 */
export function preloadScreens(): void {
  if (started) return;
  started = true;
  const run = () => {
    for (const load of [
      () => import('../routes/Habits.svelte'),
      () => import('../routes/HabitEditor.svelte'),
      () => import('../routes/Deleted.svelte'),
      () => import('../routes/Goals.svelte'),
      () => import('../routes/GoalEditor.svelte'),
      () => import('../components/LinkSheet.svelte'),
    ])
      void load().catch(() => {
        // Offline or a stale build: the screen loads (or fails) when it is opened.
      });
  };
  if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
