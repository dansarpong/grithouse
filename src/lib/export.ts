import { exportCsvZip, exportJson, EXPORT_TABLES, type ExportTables } from '../core/export';
import { habits } from './habits.svelte';
import { journal } from './journal.svelte';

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
  // The journal is exported as readable text when it is unlocked, and never as ciphertext.
  dump.tables.journal_entry = journal.rows
    .filter((r) => r.text)
    .map(({ entry, text }) => {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { enc, ...rest } = entry;
      return { ...rest, title: text!.title, body: text!.body, tags: text!.tags };
    });
  return dump;
}

/** "grithouse-2026-12-06.json" or "grithouse-2026-12-06-csv.zip": the device's date. */
export function exportFileName(kind: ExportKind, today: string): string {
  return kind === 'json' ? `grithouse-${today}.json` : `grithouse-${today}-csv.zip`;
}

/** Build the file and hand it to the browser as a download; resolves to its name. */
export async function downloadExport(kind: ExportKind, today: string): Promise<string> {
  const { tables, userId } = await dumpAll();
  const part: BlobPart =
    kind === 'json'
      ? exportJson(tables, { user_id: userId, exported_at: new Date().toISOString() })
      : (exportCsvZip(tables) as Uint8Array<ArrayBuffer>);
  const blob = new Blob([part], { type: kind === 'json' ? 'application/json' : 'application/zip' });
  const name = exportFileName(kind, today);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return name;
}
