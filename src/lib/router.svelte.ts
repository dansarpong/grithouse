export type Route =
  | '/'
  | '/goals'
  | '/goals/new'
  | `/goals/${string}`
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
  '/results',
  '/settings',
  '/settings/deleted',
  '/habits',
  '/habits/new',
];

function current(): Route {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  if (ROUTES.includes(p)) return p as Route;
  if (/^\/habits\/[^/]+$/.test(p)) return p as Route;
  if (/^\/goals\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  return '/';
}

class Router {
  route = $state<Route>(current());

  /** The habit being edited, when on its editor. */
  get habitId(): string | null {
    const m = /^\/habits\/([^/]+)$/.exec(this.route);
    return m && m[1] !== 'new' ? m[1]! : null;
  }

  /** The goal shown on its page (or selected on a laptop), when on one. */
  get goalId(): string | null {
    const m = /^\/goals\/([^/]+)(?:\/edit)?$/.exec(this.route);
    return m && m[1] !== 'new' ? m[1]! : null;
  }

  get goalEditing(): boolean {
    return /^\/goals\/[^/]+\/edit$/.test(this.route);
  }

  constructor() {
    addEventListener('popstate', () => {
      this.route = current();
    });
  }

  /** A link's click: client-side unless the user asked for a new tab or window. */
  click(e: MouseEvent, path: Route): void {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    this.go(path);
  }

  go(path: Route): void {
    if (path !== this.route) history.pushState(null, '', path);
    this.route = path;
    scrollTo(0, 0);
  }
}

export const router = new Router();
