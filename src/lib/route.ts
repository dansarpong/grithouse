export type Route =
  | '/'
  | '/goals'
  | '/goals/new'
  | `/goals/${string}`
  | '/tasks'
  | `/tasks/${string}`
  | '/projects/new'
  | `/projects/${string}`
  | '/more'
  | '/journal'
  | '/journal/new'
  | '/journal/forgot'
  | `/journal/${string}`
  | '/results'
  | '/quests'
  | '/achievements'
  | '/lists/reading'
  | '/lists/ideas'
  | `/lists/${'reading' | 'ideas'}/${string}`
  | '/reminders'
  | '/trends'
  | '/today/sections'
  | '/appearance'
  | '/appearance/hub-name'
  | '/appearance/tab-names'
  | '/appearance/level-names'
  | '/appearance/week-start'
  | '/appearance/mood-words'
  | '/appearance/journal-tags'
  | '/areas'
  | '/areas/new'
  | `/areas/${string}`
  | '/settings'
  | '/settings/deleted'
  | '/settings/journal'
  | '/settings/journal/change'
  | '/settings/journal/off'
  | '/not-found'
  | '/habits'
  | '/habits/new'
  | `/habits/${string}`;

const ROUTES: string[] = [
  '/',
  '/goals',
  '/goals/new',
  '/tasks',
  '/projects/new',
  '/more',
  '/journal',
  '/journal/new',
  '/journal/forgot',
  '/results',
  '/quests',
  '/achievements',
  '/lists/reading',
  '/lists/ideas',
  '/reminders',
  '/trends',
  '/today/sections',
  '/appearance',
  '/appearance/hub-name',
  '/appearance/tab-names',
  '/appearance/level-names',
  '/appearance/week-start',
  '/appearance/mood-words',
  '/appearance/journal-tags',
  '/areas',
  '/areas/new',
  '/settings',
  '/settings/deleted',
  '/settings/journal',
  '/settings/journal/change',
  '/settings/journal/off',
  '/habits',
  '/habits/new',
];

/** The route a path resolves to: /index.html maps to Today; any other unknown path is '/not-found' (the address itself stays as typed). */
export function routeOf(pathname: string): Route {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/index.html') return '/';
  if (ROUTES.includes(p)) return p as Route;
  if (/^\/habits\/[^/]+$/.test(p)) return p as Route;
  if (/^\/goals\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  if (/^\/tasks\/[^/]+$/.test(p)) return p as Route;
  if (/^\/lists\/(reading|ideas)\/[^/]+$/.test(p)) return p as Route;
  if (/^\/journal\/[^/]+(\/review)?$/.test(p)) return p as Route;
  if (/^\/projects\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  if (/^\/areas\/[^/]+(\/edit)?$/.test(p)) return p as Route;
  return '/not-found';
}

export interface RouteIds {
  habitId: string | null;
  goalId: string | null;
  goalEditing: boolean;
  taskId: string | null;
  projectId: string | null;
  projectEditing: boolean;
  /** The area whose page is open, or being edited. */
  areaId: string | null;
  areaEditing: boolean;
  /** The journal entry open, or 'new' for one not yet written. */
  journalId: string | null;
  journalReviewing: boolean;
}

/** The ids a route carries: the habit, goal, task or project it is about. */
export function idsOf(route: Route): RouteIds {
  const habit = /^\/habits\/([^/]+)$/.exec(route);
  const goal = /^\/goals\/([^/]+)(?:\/edit)?$/.exec(route);
  const task = /^\/tasks\/([^/]+)$/.exec(route);
  const project = /^\/projects\/([^/]+)(?:\/edit)?$/.exec(route);
  const area = /^\/areas\/([^/]+)(?:\/edit)?$/.exec(route);
  const journal = /^\/journal\/([^/]+?)(\/review)?$/.exec(route);
  const entry = journal && journal[1] !== 'forgot' ? journal[1]! : null;
  return {
    journalId: entry,
    journalReviewing: !!entry && !!journal![2],
    habitId: habit && habit[1] !== 'new' ? habit[1]! : null,
    goalId: goal && goal[1] !== 'new' ? goal[1]! : null,
    goalEditing: /^\/goals\/[^/]+\/edit$/.test(route),
    taskId: task ? task[1]! : null,
    projectId: project && project[1] !== 'new' ? project[1]! : null,
    projectEditing: /^\/projects\/[^/]+\/edit$/.test(route),
    areaId: area && area[1] !== 'new' ? area[1]! : null,
    areaEditing: /^\/areas\/[^/]+\/edit$/.test(route),
  };
}
