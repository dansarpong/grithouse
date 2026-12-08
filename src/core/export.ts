import { ENVELOPE_KEYS } from './envelope';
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

/**
 * One CSV for everything: a `table` column, then the envelope columns, then the union of every
 * other field (in the order first met). A table's own columns are filled and the rest left empty;
 * lists and maps are JSON in their cell.
 */
export function exportCsv(tables: ExportTables): string {
  const rows = ordered(tables);
  const envelope = ENVELOPE_KEYS as readonly string[];
  const own: string[] = [];
  for (const [, list] of rows)
    for (const row of list)
      for (const key of Object.keys(row))
        if (!envelope.includes(key) && !own.includes(key)) own.push(key);
  const columns = ['table', ...envelope, ...own];
  const lines = [columns.join(',')];
  for (const [table, list] of rows)
    for (const row of list)
      lines.push([table, ...columns.slice(1).map((c) => row[c])].map(cell).join(','));
  return lines.join('\r\n') + '\r\n';
}
