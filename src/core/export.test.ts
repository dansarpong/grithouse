import { describe, expect, it } from 'vitest';
import { EXPORT_TABLES, exportCsv, exportJson } from './export';

const meta = { user_id: 'u', exported_at: '2026-12-08T10:00:00.000Z' };
const env = { user_id: 'u', created_hlc: 'c', updated_hlc: 'c', device_id: 'd', deleted_at: null };
const tables = {
  habit: [
    { id: 'h2', ...env, name: 'Read, "fast"', archived: false, field_hlc: { name: 'c' } },
    { id: 'h1', ...env, name: '=SUM(A1)', archived: true, field_hlc: {}, deleted_at: '2026-12-01' },
  ],
  checkin: [
    { id: 'c1', ...env, habit_id: 'h1', local_date: '2026-12-02', value: 1, action: 'add' },
  ],
  push_subscription: [{ id: 'p', endpoint: 'https://push.example', auth: 'secret' }],
};

describe('exportJson', () => {
  it('holds every table, rows by id, tombstoned rows included', () => {
    const out = JSON.parse(exportJson(tables, meta));
    expect(out.app).toBe('grithouse');
    expect(Object.keys(out.tables)).toEqual([...EXPORT_TABLES]);
    expect(out.tables.habit.map((r: { id: string }) => r.id)).toEqual(['h1', 'h2']);
    expect(out.tables.habit[0].deleted_at).toBe('2026-12-01');
    expect(out.tables.goal).toEqual([]);
  });
  it('leaves out a device push subscription', () => {
    expect(exportJson(tables, meta)).not.toContain('secret');
    expect(EXPORT_TABLES).not.toContain('push_subscription');
  });
  it('gives the same file for the same data', () => {
    expect(exportJson(tables, meta)).toBe(exportJson(tables, meta));
  });
});

describe('exportCsv', () => {
  const lines = exportCsv(tables).trimEnd().split('\r\n');
  it('has a table column, the envelope, then the union of the other fields', () => {
    expect(lines[0]).toBe(
      'table,id,user_id,created_hlc,updated_hlc,device_id,deleted_at,field_hlc,name,archived,habit_id,local_date,value,action',
    );
    expect(lines).toHaveLength(1 + 3);
  });
  it('orders tables as the app does, rows by id, and leaves foreign columns empty', () => {
    expect(lines[1]).toContain('habit,h1,');
    expect(lines[3]).toBe(
      'checkin,c1,u,c,c,d,,,,,h1,2026-12-02,1,add'.replace('checkin', 'checkin'),
    );
  });
  it('quotes commas and quotes, writes maps as JSON and defuses formulas', () => {
    expect(lines[2]).toContain('"{""name"":""c""}"');
    expect(lines[2]).toContain('"Read, ""fast"""');
    expect(lines[1]).toContain(",'=SUM(A1),");
  });
});
