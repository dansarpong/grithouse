import type { Route } from './router.svelte';

/** A screen's name: the page title's and the help title's. A past day is named by its date. */
export type ScreenName = string;

const ROUTE_NAMES: Partial<Record<Route, ScreenName>> = {
  '/': 'Today',
  '/goals': 'Goals',
  '/results': 'Results',
  '/settings': 'Settings',
  '/settings/deleted': 'Recently deleted',
  '/habits': 'Habits',
  '/habits/new': 'New habit',
  '/goals/new': 'New goal',
};

export function routeName(route: Route): ScreenName {
  if (route.startsWith('/goals/') && route !== '/goals/new')
    return route.endsWith('/edit') ? 'Edit goal' : 'Goal';
  return ROUTE_NAMES[route] ?? 'Edit habit';
}

/** "<Screen> · GritHouse" (reference/copy.md, Page titles). */
export function pageTitle(name: ScreenName): string {
  return `${name} · GritHouse`;
}
