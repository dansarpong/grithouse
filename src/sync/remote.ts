import type { SupabaseClient } from '@supabase/supabase-js';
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
  rows: (PulledRow & { ts: string })[];
}

/** The server as the sync engine sees it. The Supabase one is below; tests use an in-memory one. */
export interface Remote {
  /** The signed-in account, or null when there is no session. Never touches the network. */
  userId(): Promise<string | null>;
  /** Send rows of one table: editable tables upsert, append-only tables ignore duplicates. */
  push(table: TableName, rows: Record<string, unknown>[]): Promise<void>;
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

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async userId() {
      const { data } = await client.auth.getSession();
      return data.session?.user.id ?? null;
    },

    async push(table, rows) {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      // Append-only: `insert ... on conflict do nothing`. No conflict target, on purpose: a
      // duplicate (kind, ref_id) under another id is a unique violation that only a target-less
      // clause absorbs. Editable: upsert on the id, and the merge trigger keeps the newer fields.
      const query =
        TABLE_KINDS[table] === 'append_only'
          ? client.from(table).upsert(rows, { ignoreDuplicates: true })
          : client.from(table).upsert(rows, { onConflict: 'id' });
      const { error, status } = await query.abortSignal(signal);
      if (error) throw failure(status, error);
    },

    async pull(after, limit) {
      const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const { data, error, status } = await client
        .rpc('pull_changes', { after_ts: after.ts, after_id: after.id, max_rows: limit })
        .abortSignal(signal);
      if (error) throw failure(status, error);
      const list = (Array.isArray(data) ? data : []) as {
        t: TableName;
        ts: string;
        r: Record<string, unknown>;
      }[];
      return {
        rows: list
          .filter((x) => x.t in TABLE_KINDS)
          .map((x) => ({ table: x.t, ts: canonicalTs(x.ts), row: x.r })),
      };
    },

    async refresh() {
      const { data, error } = await client.auth.refreshSession().catch((e: unknown) => ({
        data: { session: null },
        error: { name: 'AuthRetryableFetchError', message: String(e) },
      }));
      if (data.session) return 'ok';
      return error?.name === 'AuthRetryableFetchError' ? 'network' : 'expired';
    },
  };
}
