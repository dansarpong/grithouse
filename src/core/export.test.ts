import { describe, expect, it } from 'vitest';
import { EXPORT_TABLES, exportCsvFiles, exportCsvZip, exportJson } from './export';
import { unzip } from './zip.test-helpers';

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

describe('exportCsvFiles', () => {
  const files = exportCsvFiles(tables);
  const file = (name: string) => files.find((f) => f.name === name)!.text;
  const lines = (name: string) =>
    file(name)
      .replace(/^\uFEFF/, '')
      .trimEnd()
      .split('\r\n');

  it('has one CSV per table, in the app order, with a byte-order mark', () => {
    expect(files.map((f) => f.name)).toEqual(EXPORT_TABLES.map((t) => `${t}.csv`));
    for (const f of files) expect(f.text.startsWith('\uFEFF')).toBe(true);
  });
  it('gives each table its own columns: the envelope, then its fields', () => {
    expect(lines('habit.csv')[0]).toBe(
      'id,user_id,created_hlc,updated_hlc,device_id,deleted_at,field_hlc,name,archived',
    );
    expect(lines('checkin.csv')[0]).toBe(
      'id,user_id,created_hlc,updated_hlc,device_id,deleted_at,field_hlc,habit_id,local_date,value,action',
    );
    expect(lines('goal.csv')).toEqual([
      'id,user_id,created_hlc,updated_hlc,device_id,deleted_at,field_hlc',
    ]);
  });
  it('orders rows by id and keeps tombstoned ones', () => {
    expect(lines('habit.csv')).toHaveLength(3);
    expect(lines('habit.csv')[1]).toContain('h1,u,c,c,d,2026-12-01,');
    expect(lines('checkin.csv')[1]).toBe('c1,u,c,c,d,,,h1,2026-12-02,1,add');
  });
  it('quotes commas and quotes and writes maps as JSON', () => {
    expect(lines('habit.csv')[2]).toContain('"{""name"":""c""}"');
    expect(lines('habit.csv')[2]).toContain('"Read, ""fast"""');
  });
  it('leaves out a device push subscription', () => {
    expect(files.some((f) => f.name.startsWith('push_subscription'))).toBe(false);
    expect(files.map((f) => f.text).join('')).not.toContain('secret');
  });
  it.each(['=SUM(A1)', '+1', '-1+2', '@cmd', '\tx', '\rx'])(
    'defuses a cell starting with %j',
    (v) => {
      const row = { id: 'x', ...env, name: v, archived: false, field_hlc: {} };
      const text = exportCsvFiles({ habit: [row] }).find((f) => f.name === 'habit.csv')!.text;
      const cell = text.replace(/^\uFEFF/, '').split('\r\n')[1]!;
      expect(cell).toContain(`'${v}`);
      expect(cell).not.toMatch(new RegExp(`,${v.replace(/[+\\]/g, '\\$&')},`));
    },
  );
  it('leaves numbers and ordinary text alone', () => {
    const row = {
      id: 'x',
      ...env,
      name: 'Read -2 pages',
      archived: false,
      value: -3,
      field_hlc: {},
    };
    const text = exportCsvFiles({ habit: [row] }).find((f) => f.name === 'habit.csv')!.text;
    expect(text).toContain(',Read -2 pages,');
    expect(text).toContain(',-3');
  });
});

describe('exportCsvZip', () => {
  it('holds every CSV, readable back byte for byte', () => {
    const zip = exportCsvZip(tables, new Date(2026, 11, 8, 10, 30, 0));
    const got = unzip(zip);
    const files = exportCsvFiles(tables);
    expect(got.map((e) => e.name)).toEqual(files.map((f) => f.name));
    for (const [i, e] of got.entries()) {
      expect([...e.data.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(e.data)).toBe(files[i]!.text);
    }
  });
});
