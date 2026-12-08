export type Route =
  | '/'
  | '/goals'
  | '/goals/new'
  | `/goals/${string}`
  | '/tasks'
  | `/tasks/${string}`
  | '/projects/new'
  | `/projects/${string}`
  | '/results'
  | '/settings'
  | '/settings/deleted'
  | '/habits'
  | '/habits/new'
  | `/habits/${string}`;

const ROUTES: string[] = [
  '/',
  '/goals',
  '/goals/new',
  '/tasks',
  '/projects/new',
  '/results',
  '/settings',
  '/settings/deleted',
  '/habits',
  '/habits/new',
];

/** The route a path resolves to: unknown paths and /index.html-style leftovers map to Today. */
export function routeOf(pathname: string): Route {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (ROUTES.includes(p)) return p as Route;
  if (/^\/habits\/[^/]+$/.test(p)) return p as Route;
  if (/^\/goals\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  if (/^\/tasks\/[^/]+$/.test(p)) return p as Route;
  if (/^\/projects\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  return '/';
}
