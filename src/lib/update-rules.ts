/** Nothing typed or tapped for this long on Today is a quiet moment. */
export const IDLE_MS = 60_000;
/** A version still waiting after this long is announced with a Today banner. */
export const BANNER_AFTER_MS = 24 * 60 * 60 * 1000;

export interface UpdateState {
  /** An editor, sheet or panel is open, a field has focus, or a form holds unsaved input. */
  atRisk: boolean;
  hidden: boolean;
  onToday: boolean;
  /** Ms since the last tap, key press, wheel or touch. */
  idleMs: number;
  /** Ms since the new version took over. */
  waitedMs: number;
}

/** What a page that has a new version waiting does now (P1-UpdateStates, #97). */
export function updateMoment(s: UpdateState): 'reload' | 'banner' | 'wait' {
  if (!s.atRisk && (s.hidden || (s.onToday && s.idleMs >= IDLE_MS))) return 'reload';
  return s.waitedMs >= BANNER_AFTER_MS ? 'banner' : 'wait';
}

/** The screens that are editors: a reload there would lose what is typed. */
export const EDITOR_ROUTE =
  /^\/(?:habits\/[^/]+|goals\/new|goals\/[^/]+\/edit|projects\/new|projects\/[^/]+\/edit|tasks\/[^/]+)$/;
