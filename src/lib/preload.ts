let armed = false;
let started = false;

/** Fetches the screens that load on demand, so they open at once and work offline. */
export function preloadNow(): void {
  if (started) return;
  started = true;
  for (const load of [
    () => import('../routes/Habits.svelte'),
    () => import('../routes/HabitEditor.svelte'),
    () => import('../routes/Deleted.svelte'),
    () => import('../routes/Goals.svelte'),
    () => import('../routes/GoalEditor.svelte'),
    () => import('../components/LinkSheet.svelte'),
    () => import('../routes/Tasks.svelte'),
    () => import('../routes/TaskScreen.svelte'),
    () => import('../routes/Project.svelte'),
    () => import('../routes/ProjectEditor.svelte'),
    () => import('../components/ConfirmSheet.svelte'),
    () => import('../components/PickerSheet.svelte'),
    () => import('../routes/Results.svelte'),
    () => import('../routes/Settings.svelte'),
    () => import('../routes/Reminders.svelte'),
    () => import('../routes/Areas.svelte'),
    () => import('../routes/AreaEditor.svelte'),
    () => import('../routes/Area.svelte'),
    () => import('../lib/area-write'),
    () => import('../db/habit-write'),
    () => import('../db/amount-log'),
    () => import('../core/goal-types'),
    () => import('../lib/amount-tap'),
    () => import('../components/LogSheet.svelte'),
    () => import('../components/ProjectsSheet.svelte'),
    () => import('../routes/More.svelte'),
    () => import('../routes/Journal.svelte'),
    () => import('../components/HelpSheet.svelte'),
    () => import('../lib/game-write'),
    () => import('../lib/export'),
  ])
    void load().catch(() => {
      // Offline or a stale build: the screen loads (or fails) when it is opened.
    });
}

/**
 * Waits for the first pointer press or key press (or a route change, through `preloadNow`), so a
 * cold visit downloads only what Today needs until the person does something.
 */
export function preloadScreens(): void {
  if (armed) return;
  armed = true;
  const go = () => {
    window.removeEventListener('pointerdown', go, true);
    window.removeEventListener('keydown', go, true);
    preloadNow();
  };
  window.addEventListener('pointerdown', go, true);
  window.addEventListener('keydown', go, true);
}
