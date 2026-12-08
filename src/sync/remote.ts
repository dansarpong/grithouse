import { isAuthRefreshDiscardedError } from '@supabase/auth-js';
import type { AppClient } from '../lib/supabase';
import {
  canonicalTs,
  TABLE_KINDS,
  type PullCursor,
  type RemoteFailure,
  type TableName,
} from '../core';
import type { PulledRow } from '../db';

/** A request that did not succeed, carrying what it said. */
export class RemoteError extends Error {
  constructor(readonly failure: RemoteFailure) {
    super(failure.message);
    this.name = 'RemoteError';
  }
}

export type RefreshResult = 'ok' | 'expired' | 'network';

export interface PullPage {
  /** The rows of tables this build knows. */
  rows: (PulledRow & { ts: string })[];
  /** Rows the server sent, known tables or not: a short page is the last one. */
  count: number;
  /** The server's own time when it answered (canonical UTC text), or null from a server that doesn't say. */
  serverNow: string | null;
  /** Position of the last row sent, whatever its table, so unknown rows can't stall the cursor. */
  last: PullCursor | null;
}

/** What an append-only push left out: ids the server doesn't hold because another id took their place. */
export interface PushResult {
  dropped: string[];
}

/** The server as the sync engine sees it. The Supabase one is below; tests use an in-memory one. */
export interface Remote {
  /** The signed-in account, or null when there is no session. Never touches the network. */
  userId(): Promise<string | null>;
  /** Send rows of one table: editable tables upsert, append-only tables ignore duplicates. */
  push(table: TableName, rows: Record<string, unknown>[]): Promise<PushResult | void>;
  /** Rows after a (server_updated_at, id) position, oldest first, at most `limit`. */
  pull(after: PullCursor, limit: number): Promise<PullPage>;
  /** Ask for a new access token once. */
  refresh(): Promise<RefreshResult>;
}

/** No request is allowed to hang: a slow connection fails and backs off instead. */
export const REQUEST_TIMEOUT_MS = 30_000;

interface PgError {
  message: string;
  details?: string | null;
  code?: string | null;
}

function failure(status: number, error: PgError): RemoteError {
  return new RemoteError({
    status,
    code: error.code || null,
    message: error.message,
    details: error.details ?? null,
  });
}

/** What the remote uses of the client. */
export type RemoteClient = Pick<AppClient, 'rpc' | 'from'> & {
  auth: Pick<AppClient['auth'], 'getSession' | 'refreshSession'>;
};

export function supabaseRemote(client: RemoteClient): Remote {
  return {
    async userId() {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    },

    async push(table, rows) {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      if (TABLE_KINDS[table] === 'append_only') {
        // `push_append_only` runs `insert ... on conflict do nothing` with no conflict target. A
        // PostgREST upsert would name the primary key, so a duplicate (kind, ref_id) under another
        // id (the same XP source on two devices) would be a unique violation.
        const { data, error, status } = await client
          .rpc('push_append_only', { tbl: table, rows })
          .abortSignal(signal);
        if (error) throw failure(status, error);
        const dropped = (data as { dropped?: unknown } | null)?.dropped;
        return { dropped: Array.isArray(dropped) ? dropped.map(String) : [] };
      }
      // Editable: upsert on the id, and the merge trigger keeps the newer fields.
      const { error, status } = await client
        .from(table)
        .upsert(rows, { onConflict: 'id' })
        .abortSignal(signal);
      if (error) throw failure(status, error);
    },

    async pull(after, limit) {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const { data, error, status } = await client
        .rpc('pull_changes', { after_ts: after.ts, after_id: after.id, max_rows: limit })
        .abortSignal(signal);
      if (error) throw failure(status, error);
      const answer = (data ?? {}) as { now?: unknown; rows?: unknown };
      if (!Array.isArray(answer.rows))
        throw new RemoteError({
          status: 502,
          code: null,
          message: 'pull_changes answered without a rows list',
        });
      const list = answer.rows as {
        t: TableName;
        ts: string;
        r: Record<string, unknown>;
      }[];
      const tail = list[list.length - 1];
      return {
        rows: list
          .filter((x) => Object.hasOwn(TABLE_KINDS, x.t))
          .map((x) => ({ table: x.t, ts: canonicalTs(x.ts), row: x.r })),
        count: list.length,
        serverNow: typeof answer.now === 'string' ? canonicalTs(answer.now) : null,
        last: tail ? { ts: canonicalTs(tail.ts), id: String(tail.r.id) } : null,
      };
    },

    async refresh() {
      const { data, error } = await client.auth.refreshSession().catch((e: unknown) => ({
        data: { session: null },
        error: { name: 'AuthRetryableFetchError', message: String(e) },
      }));
      if (data.session) return 'ok';
      // Another tab refreshed first and its tokens won: ask again rather than call it expired.
      if (isAuthRefreshDiscardedError(error)) return 'network';
      return error?.name === 'AuthRetryableFetchError' ? 'network' : 'expired';
    },
  };
}
