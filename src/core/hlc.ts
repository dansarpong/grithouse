/**
 * Hybrid logical clock. A stamp is a fixed-width string that sorts correctly
 * with plain string comparison (also in Postgres with COLLATE "C"):
 *   <12 hex physical ms>-<4 hex counter>-<node id>
 * The node is the device id, which breaks ties between devices.
 *
 * Ordering comes from the stamp, never from the phone's wall clock alone: a
 * device whose clock runs behind still produces stamps greater than anything
 * it has seen, so a wrong clock can't reorder edits.
 */

export interface HlcParts {
  physical: number;
  counter: number;
  node: string;
}

/**
 * How far ahead of this device's wall clock a stamp may be. The database refuses stamps
 * more than 1 day ahead of the server; this is 3 days, never less, so a stamp the server
 * accepted is never rejected here for ordinary clock skew between devices.
 */
export const MAX_DRIFT_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * How far ahead of the wall clock this device's own clock state may sit once loaded or
 * adopted: under the server's 1 day bound, so a local stamp is never refused for it. This trades
 * a rare ordering miss (a stamp received from a peer 12 to 24 hours ahead can be undercut after a
 * restart) for never being locked out of sync.
 */
export const MAX_LOCAL_AHEAD_MS = 12 * 60 * 60 * 1000;

/** A received stamp is further ahead of the wall clock than MAX_DRIFT_MS. Sync surfaces it. */
export class HlcDriftError extends Error {
  constructor(
    readonly remote: string,
    readonly aheadByMs: number,
  ) {
    super(`HLC stamp ${remote} is ${Math.round(aheadByMs / 1000)}s ahead of this device's clock`);
    this.name = 'HlcDriftError';
  }
}

const MAX_COUNTER = 0xffff;
const MAX_PHYSICAL = 0xffffffffffff;
const STAMP_RE = /^([0-9a-f]{12})-([0-9a-f]{4})-(.+)$/;

export function formatHlc({ physical, counter, node }: HlcParts): string {
  if (!Number.isInteger(physical) || physical < 0 || physical > MAX_PHYSICAL) {
    throw new RangeError(`HLC physical time out of range: ${physical}`);
  }
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) {
    throw new RangeError(`HLC counter out of range: ${counter}`);
  }
  return `${physical.toString(16).padStart(12, '0')}-${counter.toString(16).padStart(4, '0')}-${node}`;
}

export function parseHlc(stamp: string): HlcParts {
  const m = STAMP_RE.exec(stamp);
  if (!m) throw new Error(`Invalid HLC stamp: ${stamp}`);
  return { physical: parseInt(m[1]!, 16), counter: parseInt(m[2]!, 16), node: m[3]! };
}

/** The lowest stamp for a node: what default values carry so any real edit beats them. */
export function minHlc(node: string): string {
  return formatHlc({ physical: 0, counter: 0, node });
}

export function isHlc(value: string): boolean {
  return STAMP_RE.test(value);
}

export function compareHlc(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function maxHlc(a: string, b: string): string {
  return compareHlc(a, b) >= 0 ? a : b;
}

export interface HlcState {
  physical: number;
  counter: number;
}

export class HybridLogicalClock {
  private physical: number;
  private counter: number;

  constructor(
    readonly node: string,
    private readonly wallClock: () => number = Date.now,
    state?: HlcState,
    private readonly maxDriftMs: number = MAX_DRIFT_MS,
    private readonly maxLocalAheadMs: number = MAX_LOCAL_AHEAD_MS,
  ) {
    const start = this.clamp(state ?? { physical: 0, counter: 0 });
    this.physical = start.physical;
    this.counter = start.counter;
  }

  /** State to persist so a restart can't issue a stamp lower than an earlier one. */
  get state(): HlcState {
    return { physical: this.physical, counter: this.counter };
  }

  /** Stamp for a local event (create or edit). */
  now(): string {
    const wall = this.wallClock();
    if (wall > this.physical) {
      this.physical = wall;
      this.counter = 0;
    } else {
      this.tick();
    }
    return this.current();
  }

  /**
   * Take on stored state if it is ahead of memory. Another tab may have advanced the
   * persisted clock; call this inside the write transaction before stamping. State beyond
   * wall + MAX_LOCAL_AHEAD_MS is clamped, so a local stamp stays inside the server's 1 day bound.
   */
  adopt(stored: HlcState): void {
    const state = this.clamp(stored);
    if (
      state.physical > this.physical ||
      (state.physical === this.physical && state.counter > this.counter)
    ) {
      this.physical = state.physical;
      this.counter = state.counter;
    }
  }

  /**
   * Merge a stamp received from another device; the next local stamp sorts after it.
   * Throws HlcDriftError, leaving the clock untouched, when the stamp is further
   * ahead of the wall clock than the allowed drift: one bad device clock must not
   * drag every other device's stamps into the future.
   */
  receive(remote: string): string {
    const r = parseHlc(remote);
    const wall = this.wallClock();
    if (r.physical > wall + this.maxDriftMs) throw new HlcDriftError(remote, r.physical - wall);
    const top = Math.max(wall, this.physical, r.physical);
    if (top === this.physical && top === r.physical) {
      this.counter = Math.max(this.counter, r.counter);
      this.tick();
    } else if (top === this.physical) {
      this.tick();
    } else if (top === r.physical) {
      this.physical = top;
      this.counter = r.counter;
      this.tick();
    } else {
      this.physical = top;
      this.counter = 0;
    }
    return this.current();
  }

  /** Stored state beyond wall + maxLocalAheadMs (a bad clock once, or damaged storage) is pulled back to the limit. */
  private clamp(state: HlcState): HlcState {
    const limit = this.wallClock() + this.maxLocalAheadMs;
    return state.physical > limit ? { physical: limit, counter: 0 } : state;
  }

  private tick(): void {
    if (this.counter >= MAX_COUNTER) {
      this.physical += 1;
      this.counter = 0;
    } else {
      this.counter += 1;
    }
  }

  private current(): string {
    return formatHlc({ physical: this.physical, counter: this.counter, node: this.node });
  }
}
