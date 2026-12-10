import type { Prefs } from '../core/prefs';
import type { Route } from './route';

export type ModuleId = 'tasks' | 'journal';

/** The module a route belongs to, if it belongs to one. */
export function moduleOf(route: Route): ModuleId | null {
  if (route === '/tasks' || route.startsWith('/tasks/') || route.startsWith('/projects/'))
    return 'tasks';
  if (
    route === '/journal' ||
    route.startsWith('/journal/') ||
    route.startsWith('/settings/journal')
  )
    return 'journal';
  return null;
}

/** The module a route needs that is switched off, if any. */
export function offModuleOf(
  route: Route,
  prefs: Pick<Prefs, 'tasks' | 'journal'>,
): ModuleId | null {
  const m = moduleOf(route);
  return m && !prefs[m] ? m : null;
}

export const MODULE_OFF_TEXT: Record<ModuleId, string> = {
  tasks: 'Tasks are off.',
  journal: 'Journal is off.',
};
