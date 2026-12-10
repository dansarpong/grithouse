import type { TabId } from '../core/prefs';
import type { Route } from './router.svelte';

/** A screen's name: the page title's and the help title's. A past day is named by its date. */
export type ScreenName = string;

const ROUTE_NAMES: Partial<Record<Route, ScreenName>> = {
  '/': 'Today',
  '/goals': 'Goals',
  '/tasks': 'Tasks',
  '/projects/new': 'New project',
  '/more': 'More',
  '/journal': 'Journal',
  '/journal/new': 'Journal',
  '/journal/forgot': 'Journal',
  '/results': 'Results',
  '/quests': 'Quests',
  '/achievements': 'Achievements',
  '/settings/journal': 'Journal settings',
  '/settings/journal/change': 'Journal settings',
  '/settings/journal/off': 'Journal settings',
  '/reminders': 'Reminders',
  '/trends': 'Trends',
  '/today/sections': 'Today’s sections',
  '/appearance': 'Appearance and names',
  '/appearance/hub-name': 'Hub name',
  '/appearance/tab-names': 'Tab names',
  '/appearance/level-names': 'Level names',
  '/appearance/week-start': 'Week starts on',
  '/appearance/mood-words': 'Mood words',
  '/appearance/journal-tags': 'Journal tags',
  '/areas': 'Areas',
  '/areas/new': 'New area',
  '/settings': 'Settings',
  '/settings/deleted': 'Recently deleted',
  '/not-found': 'Not found',
  '/habits': 'Habits',
  '/habits/new': 'New habit',
  '/goals/new': 'New goal',
};

export function routeName(route: Route): ScreenName {
  if (route.startsWith('/journal/')) return 'Journal';
  if (route.startsWith('/goals/') && route !== '/goals/new')
    return route.endsWith('/edit') ? 'Edit goal' : 'Goal';
  if (route.startsWith('/tasks/')) return 'Task';
  if (route.startsWith('/lists/')) return route.startsWith('/lists/ideas') ? 'Ideas' : 'Reading';
  if (route.startsWith('/projects/') && route !== '/projects/new')
    return route.endsWith('/edit') ? 'Edit project' : 'Project';
  if (route.startsWith('/areas/') && route !== '/areas/new')
    return route.endsWith('/edit') ? 'Edit area' : 'Area';
  return ROUTE_NAMES[route] ?? 'Edit habit';
}

/** "<Screen> · <Hub name>" (reference/copy.md, Page titles); the hub name is GritHouse until one is set. */
export function pageTitle(name: ScreenName, hub: string | null = null): string {
  return `${name} · ${hub ?? 'GritHouse'}`;
}

const TAB_ROUTES: Partial<Record<Route, TabId>> = {
  '/': 'today',
  '/goals': 'goals',
  '/tasks': 'tasks',
  '/journal': 'journal',
  '/more': 'more',
};

/** The tab a screen is the main page of, whose name the user may have changed. */
export function tabOf(route: Route): TabId | null {
  return TAB_ROUTES[route] ?? null;
}
