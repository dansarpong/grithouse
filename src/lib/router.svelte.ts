import { idsOf, routeOf, type Route } from './route';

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
    return idsOf(this.route).habitId;
  }

  /** The goal shown on its page (or selected on a laptop), when on one. */
  get goalId(): string | null {
    return idsOf(this.route).goalId;
  }

  get goalEditing(): boolean {
    return idsOf(this.route).goalEditing;
  }

  /** The task open in its editor (a screen on a phone, the right panel on a laptop). */
  get taskId(): string | null {
    return idsOf(this.route).taskId;
  }

  /** The project shown on its page, or being edited. */
  get projectId(): string | null {
    return idsOf(this.route).projectId;
  }

  get projectEditing(): boolean {
    return idsOf(this.route).projectEditing;
  }

  /** The area whose page is open, or being edited (M10). */
  get areaId(): string | null {
    return idsOf(this.route).areaId;
  }

  get areaEditing(): boolean {
    return idsOf(this.route).areaEditing;
  }

  get journalId(): string | null {
    return idsOf(this.route).journalId;
  }

  get journalReviewing(): boolean {
    return idsOf(this.route).journalReviewing;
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
