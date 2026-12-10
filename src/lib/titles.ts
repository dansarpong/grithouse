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
  if (route.startsWith('/projects/') && route !== '/projects/new')
    return route.endsWith('/edit') ? 'Edit project' : 'Project';
  if (route.startsWith('/areas/') && route !== '/areas/new')
    return route.endsWith('/edit') ? 'Edit area' : 'Area';
  return ROUTE_NAMES[route] ?? 'Edit habit';
}

/** "<Screen> · GritHouse" (reference/copy.md, Page titles). */
export function pageTitle(name: ScreenName): string {
  return `${name} · GritHouse`;
}
