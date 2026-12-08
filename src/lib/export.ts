import { exportCsv, exportJson, EXPORT_TABLES, type ExportTables } from '../core/export';
import { habits } from './habits.svelte';

export type ExportKind = 'json' | 'csv';

/** Every row of every table on this device, built from IndexedDB inside one transaction. */
export async function dumpAll(): Promise<{ tables: ExportTables; userId: string }> {
  const dump = await habits.enqueue(async (db, ctx) => {
    const stores = EXPORT_TABLES.map((t) => db[t]);
    const tables = await db.transaction('r', stores, async () => {
      const out: ExportTables = {};
      for (const t of EXPORT_TABLES) out[t] = await db[t].toArray();
      return out;
    });
    return { tables, userId: ctx.userId };
  }, true);
  if (!dump) throw new Error('The store is closed');
  return dump;
}

/** Build the file and hand it to the browser as a download. */
export async function downloadExport(kind: ExportKind, today: string): Promise<void> {
  const { tables, userId } = await dumpAll();
  const body =
    kind === 'json'
      ? exportJson(tables, { user_id: userId, exported_at: new Date().toISOString() })
      : exportCsv(tables);
  const blob = new Blob([body], { type: kind === 'json' ? 'application/json' : 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grithouse-export-${today}.${kind}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
