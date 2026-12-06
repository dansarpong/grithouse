import type { Route } from './router.svelte';

export type ScreenName =
  'Sign in' | 'Check your email' | 'Today' | 'Goals' | 'Results' | 'Settings';

const ROUTE_NAMES: Record<Route, ScreenName> = {
  '/': 'Today',
  '/goals': 'Goals',
  '/results': 'Results',
  '/settings': 'Settings',
};

export function routeName(route: Route): ScreenName {
  return ROUTE_NAMES[route];
}

/** "<Screen> · GritHouse" (reference/copy.md, Page titles). */
export function pageTitle(name: ScreenName): string {
  return `${name} · GritHouse`;
}
