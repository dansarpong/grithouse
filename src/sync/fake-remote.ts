// An in-memory stand-in for the server, for tests only: it merges like the database trigger,
// stamps rows with a rising server time, and can be told to fail in the ways the real one does.
import {
  MERGE_SPECS,
  TABLE_KINDS,
  mergeRecord,
  parseHlc,
  type MutableEnvelope,
  type MutableTableName,
  type PullCursor,
  type TableName,
} from '../core';
import { RemoteError, type Remote, type RefreshResult } from './remote';

type Row = Record<string, unknown> & { id: string; user_id: string };

export class FakeServer {
  tables = new Map<TableName, Map<string, Row & { ts: string }>>();
  private tick = 0;
  /** The server's wall time, whole seconds; moved forward to make time pass for the server. */
  baseMs = Date.parse('2026-12-06T10:00:00Z');
  /** Added to the server's wall time in `serverNow`, which a test moves to make time pass for an idle account. */
  clockSkewMs = 0;
  /** Epoch ms the server believes it is; stamps more than a day ahead are refused. */
  nowMs = Date.now();
  pushes: { table: TableName; rows: number }[] = [];
  pulls: PullCursor[] = [];
  /** Reject rows matching, as a CHECK would. */
  poison: ((table: TableName, row: Row) => boolean) | null = null;
  /** Fail the next requests with this (a status of 0 is a network failure), then recover. */
  failNext: { status: number; code?: string; message?: string; times: number } | null = null;

  rows(table: TableName): Row[] {
    return [...(this.tables.get(table)?.values() ?? [])];
  }

  /** The daily purge job: the habit and its children go. */
  purgeHabit(id: string): void {
    this.tables.get('habit')?.delete(id);
    for (const child of ['habit_schedule', 'checkin'] as const)
      for (const [k, c] of this.tables.get(child) ?? [])
        if (c.habit_id === id) this.tables.get(child)!.delete(k);
  }

  /** The row as stored, or undefined. */
  get(table: TableName, id: string): Row | undefined {
    return this.tables.get(table)?.get(id);
  }

  private nextTs(): string {
    this.tick += 1;
    return `${new Date(this.baseMs).toISOString().slice(0, 19)}.${String(this.tick).padStart(6, '0')}Z`;
  }

  /** Make a row visible with an explicit server time, as a transaction that committed late would. */
  put(table: TableName, row: Row, ts: string): void {
    const map = this.tables.get(table) ?? new Map();
    map.set(row.id, { ...row, ts });
    this.tables.set(table, map);
  }

  private maybeFail(): void {
    const f = this.failNext;
    if (!f || f.times <= 0) return;
    f.times -= 1;
    if (f.times === 0) this.failNext = null;
    throw new RemoteError({
      status: f.status === 0 ? null : f.status,
      code: f.code ?? null,
      message: f.message ?? 'injected failure',
    });
  }

  private stampTooFar(row: Row): boolean {
    const stamps = [row.created_hlc as string, row.updated_hlc as string];
    const fh = row.field_hlc as Record<string, string> | undefined;
    if (fh) stamps.push(...Object.values(fh));
    return stamps.some((s) => parseHlc(s).physical > this.nowMs + 86_400_000);
  }

  upsert(userId: string, table: TableName, rows: Row[]): string[] {
    const dropped: string[] = [];
    this.maybeFail();
    this.pushes.push({ table, rows: rows.length });
    for (const row of rows) {
      if (row.user_id !== userId)
        throw new RemoteError({
          status: 403,
          code: '42501',
          message: 'row violates row-level security policy',
        });
      if (this.stampTooFar(row))
        throw new RemoteError({
          status: 400,
          code: '23514',
          message: `new row for relation "${table}" violates check constraint "${table}_updated_hlc_check"`,
        });
      if (this.poison?.(table, row))
        throw new RemoteError({
          status: 400,
          code: '23514',
          message: `new row for relation "${table}" violates check constraint "${table}_name_check"`,
        });
    }
    // One statement: all or nothing.
    for (const row of rows) {
      const map = this.tables.get(table) ?? new Map<string, Row & { ts: string }>();
      this.tables.set(table, map);
      const old = map.get(row.id);
      if (TABLE_KINDS[table] === 'append_only') {
        // A second id for the same activity source (user, kind, ref_id) is ignored, like the unique key does.
        const twin =
          table === 'activity_event' &&
          [...map.values()].some(
            (x) => x.id !== row.id && x.kind === row.kind && x.ref_id === row.ref_id,
          );
        if (twin) dropped.push(row.id);
        else if (!old) map.set(row.id, { ...row, ts: this.nextTs() });
      } else if (!old) {
        map.set(row.id, { ...row, ts: this.nextTs() });
      } else {
        const stored: Record<string, unknown> = { ...old };
        delete stored.ts;
        const merged = mergeRecord(
          stored as unknown as MutableEnvelope,
          row as unknown as MutableEnvelope,
          MERGE_SPECS[table as MutableTableName],
        );
        if (merged !== (stored as unknown)) {
          map.set(row.id, { ...(merged as unknown as Row), ts: this.nextTs() });
          // The restore trigger: a habit coming back makes its append-only children pullable again.
          if (
            table === 'habit' &&
            old.deleted_at &&
            (merged as MutableEnvelope).deleted_at === null
          )
            for (const child of ['habit_schedule', 'checkin'] as const)
              for (const c of this.tables.get(child)?.values() ?? [])
                if (c.habit_id === row.id) c.ts = this.nextTs();
        }
      }
    }
    return dropped;
  }

  pull(userId: string, after: PullCursor, limit: number) {
    this.maybeFail();
    this.pulls.push(after);
    const all: { table: TableName; ts: string; row: Row }[] = [];
    for (const [table, map] of this.tables)
      for (const { ts, ...row } of map.values())
        if (row.user_id === userId && (ts > after.ts || (ts === after.ts && row.id > after.id)))
          all.push({ table, ts, row: row as Row });
    all.sort((a, b) => (a.ts === b.ts ? (a.row.id < b.row.id ? -1 : 1) : a.ts < b.ts ? -1 : 1));
    const page = all.slice(0, limit);
    const tail = page[page.length - 1];
    return {
      rows: page,
      count: page.length,
      serverNow: `${new Date(this.baseMs + this.clockSkewMs).toISOString().slice(0, 19)}.000000Z`,
      last: tail ? { ts: tail.ts, id: tail.row.id } : null,
    };
  }
}

export class FakeRemote implements Remote {
  /** null: no session. */
  user: string | null;
  /** The access token is expired until refresh() succeeds. */
  expired = false;
  refreshResult: RefreshResult = 'ok';
  refreshes = 0;
  /** Requests this remote made, so a test can tell which tab sent what. */
  pushCalls = 0;
  pullCalls = 0;

  constructor(
    readonly server: FakeServer,
    user: string | null,
  ) {
    this.user = user;
  }

  async userId() {
    return this.user;
  }

  private checkToken(): void {
    if (this.expired)
      throw new RemoteError({ status: 401, code: 'PGRST301', message: 'JWT expired' });
  }

  async push(table: TableName, rows: Record<string, unknown>[]) {
    this.pushCalls += 1;
    this.checkToken();
    const dropped = this.server.upsert(this.user!, table, rows as Row[]);
    return TABLE_KINDS[table] === 'append_only' ? { dropped } : undefined;
  }

  async pull(after: PullCursor, limit: number) {
    this.pullCalls += 1;
    this.checkToken();
    return this.server.pull(this.user!, after, limit);
  }

  async refresh(): Promise<RefreshResult> {
    this.refreshes += 1;
    if (this.refreshResult === 'ok') this.expired = false;
    return this.refreshResult;
  }
}
