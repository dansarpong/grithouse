import { ENVELOPE_KEYS } from './envelope';
import { zipStore } from './zip';
import { TABLE_NAMES, type TableName } from './types';

/** Tables left out of an export: a device's push endpoint and keys aren't the user's own data. */
const SKIPPED: readonly TableName[] = ['push_subscription'];

type Row = Record<string, unknown>;

export type ExportTables = Partial<Record<TableName, readonly object[]>>;

export const EXPORT_TABLES: readonly TableName[] = TABLE_NAMES.filter((t) => !SKIPPED.includes(t));

export interface ExportMeta {
  user_id: string;
  exported_at: string;
}

const byId = (a: Row, b: Row) =>
  String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;

/** Every table in a fixed order, rows by id: the same data always gives the same file. */
function ordered(tables: ExportTables): [TableName, Row[]][] {
  return EXPORT_TABLES.map((t) => [t, [...((tables[t] ?? []) as Row[])].sort(byId)]);
}

/** One JSON document: the rows of every table, tombstoned ones included (they carry `deleted_at`). */
export function exportJson(tables: ExportTables, meta: ExportMeta): string {
  return JSON.stringify(
    { app: 'grithouse', format: 1, ...meta, tables: Object.fromEntries(ordered(tables)) },
    null,
    2,
  );
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  // A spreadsheet runs a text cell that starts with one of these as a formula.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const BOM = '\uFEFF';

/** The CSV of one table: the envelope columns, then that table's own fields in the order first met. */
function tableCsv(rows: readonly Row[]): string {
  const envelope = ENVELOPE_KEYS as readonly string[];
  const own: string[] = [];
  for (const row of rows)
    for (const key of Object.keys(row))
      if (!envelope.includes(key) && !own.includes(key)) own.push(key);
  const columns = [...envelope, ...own];
  const lines = [columns.join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c])).join(','));
  return BOM + lines.join('\r\n') + '\r\n';
}

/** One CSV per table (a UTF-8 byte-order mark first, so a spreadsheet reads the accents), rows by id. */
export function exportCsvFiles(tables: ExportTables): { name: string; text: string }[] {
  return ordered(tables).map(([table, rows]) => ({ name: `${table}.csv`, text: tableCsv(rows) }));
}

/** The CSV files as one store-only zip. */
export function exportCsvZip(tables: ExportTables, at?: Date): Uint8Array {
  const enc = new TextEncoder();
  return zipStore(
    exportCsvFiles(tables).map((f) => ({ name: f.name, data: enc.encode(f.text) })),
    at,
  );
}
