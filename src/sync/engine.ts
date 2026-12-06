import { liveQuery } from 'dexie';
import {
  backoffMs,
  canonicalTs,
  chunk,
  classifyFailure,
  collapseOutbox,
  hasStaleStamp,
  isDefiniteHlcFailure,
  maxCursor,
  pullStart,
  type FailureKind,
  type PendingRecord,
  type PullCursor,
  type RecordContext,
  type TableName,
} from '../core';
import {
  applyPulled,
  dropLocalRows,
  loadRowsFor,
  markPushed,
  noteAttempt,
  purgeTombstones,
  quarantine,
  quarantinedCount,
  readCursor,
  readLastSynced,
  requeueQuarantined,
  restampStored,
  writeCursor,
  writeLastSynced,
  type GritDb,
  type OutboxEntry,
} from '../db';
import { RemoteError, type Remote } from './remote';

/** Rows per push request and per pull page. */
export const PUSH_BATCH = 100;
export const PULL_PAGE = 500;
/** How much outbox one pass reads; the rest goes in the next pass. */
const PASS_LIMIT = 2000;
/** While a tab is visible, a quiet pull this often picks up other devices' changes. */
export const POLL_MS = 2 * 60 * 1000;
/** With every tab hidden the leader still pulls, but this rarely. */
export const HIDDEN_POLL_MS = 15 * 60 * 1000;
/** Coming back to a tab pulls if the last pull is older than this. */
const FOCUS_PULL_MS = 15_000;
const COALESCE_MS = 300;
const LOCK_PREFIX = 'grithouse-sync-';

export type SyncFailure = FailureKind | 'account';

/** What the UI shows. Every tab reads one: the leader's own, or the leader's as broadcast. */
export interface SyncSnapshot {
  /** A pass is under way. */
  running: boolean;
  /** ISO time of the last pass that went all the way through. */
  lastSyncedAt: string | null;
  /** Why the last pass stopped short, or null when it went through. */
  failure: SyncFailure | null;
  /** Changes the server refused for good and sync set aside. */
  quarantined: number;
  /** Epoch ms of the next background retry, or null. */
  retryAt: number | null;
}

export interface EngineOptions {
  db: GritDb;
  ctx: RecordContext;
  remote: Remote;
  now?: () => number;
  online?: () => boolean;
  random?: () => number;
  pollMs?: number;
  hiddenPollMs?: number;
  /** The running build. Changes the server refused are tried again once per build. */
  build?: string;
  /** Web Locks; null runs without leader election (every tab syncs: safe, only wasteful). */
  locks?: LockManager | null;
  /** BroadcastChannel factory, null to share nothing between tabs. */
  channel?: ((name: string) => BroadcastChannel) | null;
}

const EMPTY: SyncSnapshot = {
  running: false,
  lastSyncedAt: null,
  failure: null,
  quarantined: 0,
  retryAt: null,
};

type ChannelMessage =
  { kind: 'snap'; snap: SyncSnapshot } | { kind: 'poke'; reason: 'online' | 'visible' };

type Item = Awaited<ReturnType<typeof loadRowsFor>>[number];

export class SyncEngine {
  private readonly db: GritDb;
  private readonly ctx: RecordContext;
  private readonly remote: Remote;
  private readonly now: () => number;
  private readonly online: () => boolean;
  private readonly random: () => number;
  private readonly pollMs: number;
  private readonly hiddenPollMs: number;
  private readonly build: string | undefined;
  private readonly locks: LockManager | null;
  private readonly channelFactory: ((name: string) => BroadcastChannel) | null;

  private snap: SyncSnapshot = { ...EMPTY };
  private listeners = new Set<(s: SyncSnapshot) => void>();
  private stopped = false;
  private started = false;
  private failures = 0;
  private lastPullAt = 0;
  private wake: (() => void) | null = null;
  private pokeNext = false;
  private forcePull = false;
  private leaderAbort = new AbortController();
  private channel: BroadcastChannel | null = null;
  private cleanups: (() => void)[] = [];
  private running: Promise<void> | null = null;
  private leaderNow = false;

  constructor(opts: EngineOptions) {
    this.db = opts.db;
    this.ctx = opts.ctx;
    this.remote = opts.remote;
    this.now = opts.now ?? Date.now;
    this.online =
      opts.online ?? (() => (typeof navigator === 'undefined' ? true : navigator.onLine));
    this.random = opts.random ?? Math.random;
    this.pollMs = opts.pollMs ?? POLL_MS;
    this.hiddenPollMs = opts.hiddenPollMs ?? HIDDEN_POLL_MS;
    this.build = opts.build;
    this.locks =
      opts.locks === undefined
        ? typeof navigator !== 'undefined'
          ? (navigator.locks ?? null)
          : null
        : opts.locks;
    this.channelFactory =
      opts.channel === undefined
        ? typeof BroadcastChannel === 'undefined'
          ? null
          : (name) => new BroadcastChannel(name)
        : opts.channel;
  }

  get snapshot(): SyncSnapshot {
    return this.snap;
  }

  subscribe(listener: (s: SyncSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snap);
    return () => this.listeners.delete(listener);
  }

  /**
   * Begin syncing in the background. One tab per account holds a Web Lock and syncs; the others
   * wait on it and take over if it closes, and read its state from a BroadcastChannel.
   */
  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    void this.hydrate();
    if (this.channelFactory) {
      const channel = this.channelFactory(`${LOCK_PREFIX}${this.ctx.userId}`);
      channel.onmessage = (e: MessageEvent<ChannelMessage>) => {
        const msg = e.data;
        if (msg.kind === 'poke') {
          if (this.leaderNow) this.wakeFor(msg.reason);
          return;
        }
        if (this.leaderNow) return;
        this.snap = { ...msg.snap };
        this.emit(false);
      };
      this.channel = channel;
    }
    // Every tab watches the connection and its own visibility: the leader acts on it, a follower
    // asks the leader (which may be hidden, and would not otherwise know a visible tab wants fresh data).
    const onOnline = () => this.nudge('online');
    const onVisible = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible')
        this.nudge('visible');
    };
    if (typeof addEventListener === 'function') addEventListener('online', onOnline);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    this.cleanups.push(() => {
      if (typeof removeEventListener === 'function') removeEventListener('online', onOnline);
      if (typeof document !== 'undefined')
        document.removeEventListener('visibilitychange', onVisible);
    });
    const lock = `${LOCK_PREFIX}${this.ctx.userId}`;
    if (this.locks) {
      void this.locks
        .request(lock, { signal: this.leaderAbort.signal }, async () => {
          if (this.stopped) return;
          await this.lead();
        })
        .catch(() => undefined);
    } else void this.lead();
  }

  /** Stop for good: signing out or switching account. A pass in flight finishes quietly and writes nothing. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.leaderAbort.abort();
    for (const c of this.cleanups.splice(0)) c();
    this.channel?.close();
    this.channel = null;
    this.wake?.();
    this.listeners.clear();
    await this.running?.catch(() => undefined);
  }

  /** Ask for a pass soon (a local write, the connection coming back). */
  poke(options: { pull?: boolean; resetBackoff?: boolean } = {}): void {
    if (options.pull) this.forcePull = true;
    if (options.resetBackoff) this.failures = 0;
    this.pokeNext = true;
    this.wake?.();
  }

  /**
   * One pass now: push everything waiting, then pull if due (or `pull: true`). Resolves when it is
   * done; failures are recorded in the snapshot, not thrown. Used by the loop and by tests.
   */
  async syncNow(options: { pull?: boolean } = {}): Promise<void> {
    if (this.running) return this.running;
    const run = this.pass(options.pull ?? false).finally(() => {
      this.running = null;
    });
    this.running = run;
    return run;
  }

  private async lead(): Promise<void> {
    this.leaderNow = true;
    const watching = liveQuery(() => this.db.outbox.count()).subscribe({
      next: (n) => {
        if (n > 0) this.poke();
      },
      error: () => undefined,
    });
    this.cleanups.push(() => watching.unsubscribe());
    this.forcePull = true;
    while (!this.stopped) {
      if (this.online()) await this.syncNow({ pull: this.forcePull || this.pullDue() });
      if (this.stopped) break;
      const woken = await this.sleep();
      // Taps in a burst share one pass.
      if (woken && !this.stopped) await new Promise((r) => setTimeout(r, COALESCE_MS));
    }
    this.leaderNow = false;
  }

  private pullDue(): boolean {
    const visible = typeof document === 'undefined' || document.visibilityState === 'visible';
    return this.now() - this.lastPullAt >= (visible ? this.pollMs : this.hiddenPollMs);
  }

  /** This tab came online or became visible: the leader acts, a follower tells the leader. */
  private nudge(reason: 'online' | 'visible'): void {
    if (this.leaderNow) this.wakeFor(reason);
    else this.channel?.postMessage({ kind: 'poke', reason } satisfies ChannelMessage);
  }

  private wakeFor(reason: 'online' | 'visible'): void {
    if (reason === 'online') this.poke({ pull: true, resetBackoff: true });
    else this.poke({ pull: this.now() - this.lastPullAt > FOCUS_PULL_MS });
  }

  /** Wait for the next reason to run: a poke, the poll timer, the backoff, or a stop. */
  private sleep(): Promise<boolean> {
    if (this.pokeNext && this.failures === 0) {
      this.pokeNext = false;
      return Promise.resolve(true);
    }
    this.pokeNext = false;
    const delay = this.failures > 0 ? backoffMs(this.failures, this.random) : this.pollMs;
    this.set({ retryAt: this.failures > 0 ? this.now() + delay : null });
    return new Promise<boolean>((resolve) => {
      const done = (woken: boolean) => () => {
        clearTimeout(timer);
        this.wake = null;
        resolve(woken);
      };
      const timer = setTimeout(done(false), delay);
      // A local write during a backoff waits for the backoff; coming online or back to the tab doesn't.
      this.wake = () => {
        if (this.stopped || this.failures === 0 || this.forcePull) done(true)();
        else this.pokeNext = false;
      };
    });
  }

  private async hydrate(): Promise<void> {
    try {
      if (this.build) await requeueQuarantined(this.db, this.build);
      const [lastSyncedAt, quarantined] = await Promise.all([
        readLastSynced(this.db),
        quarantinedCount(this.db),
      ]);
      if (this.stopped) return;
      this.set({ lastSyncedAt, quarantined });
    } catch {
      /* database closed */
    }
  }

  private set(patch: Partial<SyncSnapshot>): void {
    if (this.stopped) return;
    const next = { ...this.snap, ...patch };
    const changed = (Object.keys(next) as (keyof SyncSnapshot)[]).some(
      (k) => next[k] !== this.snap[k],
    );
    this.snap = next;
    if (changed) this.emit(true);
  }

  private emit(broadcast: boolean): void {
    for (const l of this.listeners) l(this.snap);
    if (broadcast && this.leaderNow)
      this.channel?.postMessage({ kind: 'snap', snap: this.snap } satisfies ChannelMessage);
  }

  private async pass(pull: boolean): Promise<void> {
    if (this.stopped) return;
    this.set({ running: true });
    try {
      await this.checkAccount();
      // A change the server keeps refusing doesn't stop what comes in: pull, then report it.
      const blocked = await this.pushAll();
      if (pull || this.forcePull) {
        // A pull that fails stays wanted; one asked for while it runs is a new request.
        this.forcePull = false;
        try {
          await this.pullAll();
        } catch (e) {
          this.forcePull = true;
          throw e;
        }
        this.lastPullAt = this.now();
      }
      if (blocked) throw blocked;
      if (this.stopped) return;
      const at = new Date(this.now()).toISOString();
      await writeLastSynced(this.db, at);
      await purgeTombstones(this.db, new Date(this.now())).catch(() => 0);
      this.failures = 0;
      this.set({
        running: false,
        failure: null,
        lastSyncedAt: at,
        quarantined: await quarantinedCount(this.db),
        retryAt: null,
      });
    } catch (e) {
      if (this.stopped) return;
      const failure = e instanceof RemoteError ? classifyFailure(e.failure) : null;
      if (e instanceof AccountChanged) {
        this.set({ running: false, failure: 'account' });
        void this.stop();
        return;
      }
      this.failures += 1;
      this.set({
        running: false,
        failure: failure ?? 'transient',
        quarantined: await quarantinedCount(this.db).catch(() => this.snap.quarantined),
      });
    }
  }

  /** Sign-out or an account switch must never leave this engine pushing under another identity. */
  private async checkAccount(): Promise<void> {
    const id = await this.remote.userId();
    if (id === null)
      throw new RemoteError({ status: 401, code: 'PGRST301', message: 'No session' });
    if (id !== this.ctx.userId) throw new AccountChanged();
  }

  // ---- push ----

  /** Returns the error to report once the pass is over when a batch stays blocked, else null. */
  private async pushAll(): Promise<RemoteError | null> {
    let blocked = false;
    for (;;) {
      const entries = await this.db.outbox.orderBy('seq').limit(PASS_LIMIT).toArray();
      if (entries.length === 0) break;
      const items = await loadRowsFor(this.db, collapseOutbox(entries));
      const byTable = new Map<TableName, Item[]>();
      for (const item of items) {
        const list = byTable.get(item.group.table) ?? [];
        list.push(item);
        byTable.set(item.group.table, list);
      }
      for (const [table, list] of byTable) {
        for (const batch of chunk(list, PUSH_BATCH)) {
          if (this.stopped) return null;
          if (await this.pushBatch(table, batch, false)) blocked = true;
        }
      }
      if (blocked || entries.length < PASS_LIMIT) break;
    }
    return blocked
      ? new RemoteError({
          status: 400,
          code: '23514',
          message:
            'A stamp is past the server bound (created_hlc_check): check this device’s clock',
        })
      : null;
  }

  /** Returns true when the batch was left in the outbox because the server keeps refusing its stamps. */
  private async pushBatch(table: TableName, items: Item[], restamped: boolean): Promise<boolean> {
    if (items.length === 0) return false;
    const groups: PendingRecord<OutboxEntry>[] = items.map((i) => i.group);
    try {
      const result = await this.sendWithRefresh(
        table,
        items.map((i) => i.row),
      );
      if (this.stopped) return false;
      await markPushed(this.db, groups);
      // The server already holds that source under another id: the pull brings it, and this copy
      // would only count twice.
      if (result?.dropped.length) await dropLocalRows(this.db, table, result.dropped);
      return false;
    } catch (e) {
      if (!(e instanceof RemoteError) || this.stopped) throw e;
      const kind = classifyFailure(e.failure);
      if (kind === 'network' || kind === 'transient' || kind === 'auth') {
        await noteAttempt(this.db, groups, e.message).catch(() => undefined);
        throw e;
      }
      if (kind === 'hlc') {
        const stale = items.filter((i) => hasStaleStamp(i.row, this.now()));
        if (stale.length > 0 && !restamped) {
          // Never the same stamp again: give the stale ones fresh stamps and push the batch anew.
          const fresh: Item[] = [];
          for (const item of items) {
            const row = await restampStored(this.db, this.ctx, table, item.row.id, this.now());
            if (row) fresh.push({ group: item.group, row });
          }
          return this.pushBatch(table, fresh, true);
        }
        if (isDefiniteHlcFailure(e.failure) && items.length === 1) {
          // The stamps look fine here yet the server refuses them: the clocks disagree. Keep the
          // change and try again on the next backoff; sync of everything else carries on.
          await noteAttempt(this.db, groups, e.message).catch(() => undefined);
          return true;
        }
      }
      // A row the server will never take. Halve the batch until the culprit stands alone, then set it aside.
      if (items.length > 1) {
        const mid = Math.ceil(items.length / 2);
        const [a, b] = [
          await this.pushBatch(table, items.slice(0, mid), restamped),
          await this.pushBatch(table, items.slice(mid), restamped),
        ];
        return a || b;
      }
      await quarantine(
        this.db,
        items[0]!.group,
        { code: e.failure.code, message: e.message },
        new Date(this.now()).toISOString(),
      );
      return false;
    }
  }

  private async sendWithRefresh(table: TableName, rows: Record<string, unknown>[]) {
    return this.withRefresh(() => this.remote.push(table, rows));
  }

  /** Run a request; on an expired token refresh the session once and run it again. */
  private async withRefresh<T>(request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (e) {
      if (!(e instanceof RemoteError) || classifyFailure(e.failure) !== 'auth') throw e;
      const refreshed = await this.remote.refresh();
      if (refreshed === 'network')
        throw new RemoteError({
          status: null,
          code: null,
          message: 'Offline while refreshing the session',
        });
      if (refreshed === 'expired') throw e;
      await this.checkAccount();
      return request();
    }
  }

  // ---- pull ----

  private async pullAll(): Promise<void> {
    let stored = await readCursor(this.db);
    let position: PullCursor = pullStart(stored);
    for (;;) {
      const after = position;
      const page = await this.withRefresh(() => this.remote.pull(after, PULL_PAGE));
      if (this.stopped) return;
      if (page.count === 0 || !page.last) return;
      await applyPulled(this.db, this.ctx, page.rows);
      position = { ts: canonicalTs(page.last.ts), id: page.last.id };
      stored = stored ? maxCursor(stored, position) : position;
      await writeCursor(this.db, stored);
      if (page.count < PULL_PAGE) return;
    }
  }
}

class AccountChanged extends Error {}
