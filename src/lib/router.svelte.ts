import { routeOf, type Route } from './route';

export type { Route };

function current(): Route {
  return routeOf(location.pathname);
}

class Router {
  route = $state<Route>(current());
  /** The screen before this one (where a task was opened from). */
  last: Route | null = null;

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

  /** The task open in its editor (a screen on a phone, the right panel on a laptop). */
  get taskId(): string | null {
    const m = /^\/tasks\/([^/]+)$/.exec(this.route);
    return m ? m[1]! : null;
  }

  /** The project shown on its page, or being edited. */
  get projectId(): string | null {
    const m = /^\/projects\/([^/]+)(?:\/edit)?$/.exec(this.route);
    return m && m[1] !== 'new' ? m[1]! : null;
  }

  get projectEditing(): boolean {
    return /^\/projects\/[^/]+\/edit$/.test(this.route);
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
    if (path !== this.route) this.last = this.route;
    this.route = path;
    scrollTo(0, 0);
  }
}

export const router = new Router();
