export type Route = '/' | '/goals' | '/results' | '/settings';

const ROUTES: Route[] = ['/', '/goals', '/results', '/settings'];

function current(): Route {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  return (ROUTES as string[]).includes(p) ? (p as Route) : '/';
}

class Router {
  route = $state<Route>(current());

  constructor() {
    addEventListener('popstate', () => {
      this.route = current();
    });
  }

  go(path: Route): void {
    if (path !== this.route) history.pushState(null, '', path);
    this.route = path;
    scrollTo(0, 0);
  }
}

export const router = new Router();
