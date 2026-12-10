import type { GritDb } from '../db';
import type { RecordContext } from '../core';
import { importAgain } from '../lib/reload';
import type { SyncEngine } from './engine';

/** A browser can remember a failed import: when one fails, the same file is fetched under a fresh URL and that module is used. */
const fresh = <T>(load: () => Promise<T>): Promise<T> => load().catch((e) => importAgain(load, e));

/** Builds the sync engine; its code and the network client load here, not with Today. */
export async function createEngine(db: GritDb, ctx: RecordContext): Promise<SyncEngine> {
  const [{ SyncEngine }, { supabaseRemote }, { supabase }] = await Promise.all([
    fresh(() => import('./engine')),
    fresh(() => import('./remote')),
    fresh(() => import('../lib/supabase')),
  ]);
  return new SyncEngine({
    db,
    ctx,
    remote: supabaseRemote(supabase),
    build: typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : undefined,
  });
}
