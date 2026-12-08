import { AuthRefreshDiscardedError } from '@supabase/auth-js';
import { describe, expect, it } from 'vitest';
import { supabaseRemote, type RemoteClient } from './remote';

function clientWith(data: unknown, calls: { fn: string; args: unknown }[] = []): RemoteClient {
  return {
    rpc(fn: string, args: unknown) {
      calls.push({ fn, args });
      return { abortSignal: () => Promise.resolve({ data, error: null, status: 200 }) };
    },
  } as unknown as RemoteClient;
}

describe('supabaseRemote', () => {
  it('moves the cursor past rows of tables it does not know, so they cannot stall it', async () => {
    const remote = supabaseRemote(
      clientWith({
        now: '2026-12-06T10:00:01.000000Z',
        rows: [
          { t: 'habit', ts: '2026-12-06T10:00:00.000001Z', r: { id: 'a' } },
          { t: 'from_the_future', ts: '2026-12-06T10:00:00.000002Z', r: { id: 'b' } },
          { t: 'toString', ts: '2026-12-06T10:00:00.000003Z', r: { id: 'c' } },
        ],
      }),
    );
    const page = await remote.pull({ ts: '2026-12-06T09:00:00.000000Z', id: 'x' }, 500);
    expect(page.rows.map((r) => r.table)).toEqual(['habit']);
    expect(page.count).toBe(3);
    expect(page.serverNow).toBe('2026-12-06T10:00:01.000000Z');
    expect(page.last).toEqual({ ts: '2026-12-06T10:00:00.000003Z', id: 'c' });
  });

  it('pushes append-only rows through push_append_only and reports what was dropped', async () => {
    const calls: { fn: string; args: unknown }[] = [];
    const remote = supabaseRemote(clientWith({ dropped: ['x'] }, calls));
    const res = await remote.push('activity_event', [{ id: 'x' }]);
    expect(calls).toEqual([
      { fn: 'push_append_only', args: { tbl: 'activity_event', rows: [{ id: 'x' }] } },
    ]);
    expect(res).toEqual({ dropped: ['x'] });
  });

  it('fails a pull whose answer has no rows list, rather than reading it as an empty page', async () => {
    const cursor = { ts: '2026-12-06T09:00:00.000000Z', id: 'x' };
    for (const data of [null, {}, { now: 'x' }, { rows: 'no' }, []]) {
      await expect(supabaseRemote(clientWith(data)).pull(cursor, 500)).rejects.toMatchObject({
        failure: { status: 502 },
      });
    }
  });

  it('retries rather than expires when another tab refreshed first', async () => {
    const client = {
      auth: {
        getSession: () => Promise.resolve({ data: { session: null } }),
        refreshSession: () =>
          Promise.resolve({ data: { session: null }, error: new AuthRefreshDiscardedError() }),
      },
    } as unknown as RemoteClient;
    expect(await supabaseRemote(client).refresh()).toBe('network');
  });
});
