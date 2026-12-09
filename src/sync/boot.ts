import type { GritDb } from '../db';
import type { RecordContext } from '../core';
import type { SyncEngine } from './engine';

/** Builds the sync engine; its code and the network client load here, not with Today. */
export async function createEngine(db: GritDb, ctx: RecordContext): Promise<SyncEngine> {
  const [{ SyncEngine }, { supabaseRemote }, { supabase }] = await Promise.all([
    import('./engine'),
    import('./remote'),
    import('../lib/supabase'),
  ]);
  return new SyncEngine({
    db,
    ctx,
    remote: supabaseRemote(supabase),
    build: typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : undefined,
  });
}
