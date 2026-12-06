import { describe, expect, it } from 'vitest';
import type { MutableEnvelope } from './envelope';
import { MERGE_SPECS, mergeRecord, newestStamp, type MergeSpec } from './merge';
import { TABLE_KINDS, type MutableTableName } from './types';

// Later migrations replace a trigger (drop, create): the last one in file order wins.
const migrations = import.meta.glob('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const migration = Object.keys(migrations)
  .sort()
  .map((k) => migrations[k])
  .join('\n');

const stamp = (ms: number, node = 'a') => `${ms.toString(16).padStart(12, '0')}-0000-${node}`;

interface Doc extends MutableEnvelope {
  name: string;
  color: string;
  archived: boolean;
  prefs: Record<string, unknown>;
  body: string;
  enc: string;
}

function doc(over: Partial<Doc> & { stamps?: Record<string, number> } = {}): Doc {
  const { stamps = {}, ...rest } = over;
  const base: Doc = {
    id: 'id1',
    user_id: 'u',
    created_hlc: stamp(1),
    updated_hlc: stamp(1),
    device_id: 'a',
    deleted_at: null,
    field_hlc: {},
    name: 'Workout',
    color: 'clay',
    archived: false,
    prefs: {},
    body: 'b0',
    enc: 'e0',
    ...rest,
  };
  for (const key of ['name', 'color', 'archived', 'deleted_at', 'body', 'enc']) {
    base.field_hlc[key] = stamp(stamps[key] ?? 1);
  }
  return base;
}

const SPEC: MergeSpec = { maps: ['prefs'], groups: [['body', 'enc']] };

describe('mergeRecord', () => {
  it('keeps the newer value of each field, so a rename and a recolour both survive', () => {
    const phone = doc({ name: 'Run', stamps: { name: 5 }, updated_hlc: stamp(5, 'p') });
    const laptop = doc({ color: 'sage', stamps: { color: 6 }, updated_hlc: stamp(6, 'l') });
    const a = mergeRecord(phone, laptop, SPEC);
    const b = mergeRecord(laptop, phone, SPEC);
    expect(a).toMatchObject({ name: 'Run', color: 'sage' });
    expect(b).toMatchObject({ name: 'Run', color: 'sage' });
    expect(a.field_hlc).toEqual(b.field_hlc);
    expect(a.updated_hlc).toBe(stamp(6, 'l'));
  });

  it('ties on a stamp keep the local value, and the same stamp is never a change', () => {
    const local = doc({ name: 'Run', stamps: { name: 5 } });
    const remote = doc({ name: 'Swim', stamps: { name: 5 } });
    expect(mergeRecord(local, remote, SPEC)).toBe(local);
    expect(mergeRecord(local, local, SPEC)).toBe(local);
  });

  it('an older edit never overwrites a newer one', () => {
    const local = doc({ name: 'Run', stamps: { name: 9 } });
    const remote = doc({ name: 'Swim', stamps: { name: 3 } });
    expect(mergeRecord(local, remote, SPEC)).toBe(local);
  });

  it('a delete beats a concurrent edit and keeps the edit', () => {
    const edited = doc({ name: 'Run', stamps: { name: 7 }, updated_hlc: stamp(7) });
    const deleted = doc({
      deleted_at: '2026-12-06T10:00:00Z',
      stamps: { deleted_at: 6 },
      updated_hlc: stamp(6),
    });
    for (const [x, y] of [
      [edited, deleted],
      [deleted, edited],
    ] as const) {
      const m = mergeRecord(x, y, SPEC);
      expect(m.deleted_at).toBe('2026-12-06T10:00:00Z');
      expect(m.name).toBe('Run');
    }
  });

  it('a re-sent old delete cannot undo a restore, and a newer restore undoes a delete', () => {
    const restored = doc({ deleted_at: null, stamps: { deleted_at: 9 } });
    const oldDelete = doc({ deleted_at: '2026-12-01T00:00:00Z', stamps: { deleted_at: 4 } });
    expect(mergeRecord(restored, oldDelete, SPEC).deleted_at).toBeNull();
    expect(mergeRecord(oldDelete, restored, SPEC).deleted_at).toBeNull();
  });

  it('a delete with an older stamp than an earlier restore does not apply', () => {
    const live = doc({ deleted_at: null, stamps: { deleted_at: 8 } });
    const stale = doc({ deleted_at: '2026-12-01T00:00:00Z', stamps: { deleted_at: 2 } });
    expect(mergeRecord(live, stale, SPEC)).toBe(live);
  });

  it('two devices that deleted the same row converge on the later delete, whole record', () => {
    const early = doc({
      deleted_at: '2026-12-06T10:00:00Z',
      stamps: { deleted_at: 6 },
      updated_hlc: stamp(6, 'p'),
      device_id: 'p',
    });
    const late = doc({
      deleted_at: '2026-12-06T11:00:00Z',
      stamps: { deleted_at: 8 },
      updated_hlc: stamp(8, 'l'),
      device_id: 'l',
    });
    const a = mergeRecord(early, late, SPEC);
    const b = mergeRecord(late, early, SPEC);
    expect(a.deleted_at).toBe('2026-12-06T11:00:00Z');
    expect(a.updated_hlc).toBe(stamp(8, 'l'));
    expect(a.device_id).toBe('l');
    expect(a.field_hlc.deleted_at).toBe(stamp(8));
    expect(b).toBe(late);
    expect(a).toEqual(late);
  });

  it('merges map columns per key', () => {
    const a = doc({ prefs: { theme: 'dark' } });
    a.field_hlc['prefs.theme'] = stamp(5);
    const b = doc({ prefs: { section: 'Habits' } });
    b.field_hlc['prefs.section'] = stamp(6);
    const ab = mergeRecord(a, b, SPEC);
    const ba = mergeRecord(b, a, SPEC);
    expect(ab.prefs).toEqual({ theme: 'dark', section: 'Habits' });
    expect(ba.prefs).toEqual(ab.prefs);
  });

  it('fields written together follow the first one’s stamp', () => {
    const a = doc({ body: 'one', enc: 'k1', stamps: { body: 5, enc: 5 } });
    const b = doc({ body: 'two', enc: 'k2', stamps: { body: 6, enc: 6 } });
    expect(mergeRecord(a, b, SPEC)).toMatchObject({ body: 'two', enc: 'k2' });
    expect(mergeRecord(b, a, SPEC)).toMatchObject({ body: 'two', enc: 'k2' });
  });

  it('converges whatever the order, for random concurrent histories', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)]!;
    const random = (node: string): Doc => {
      const d = doc({ device_id: node });
      let top = 1;
      for (const key of ['name', 'color', 'archived', 'deleted_at'] as const) {
        if (rand() < 0.6) {
          const t = 2 + Math.floor(rand() * 40);
          top = Math.max(top, t);
          d.field_hlc[key] = stamp(t, node);
          (d as unknown as Record<string, unknown>)[key] =
            key === 'archived'
              ? rand() < 0.5
              : key === 'deleted_at'
                ? rand() < 0.5
                  ? null
                  : 'x'
                : `${key}-${node}-${t}`;
        }
      }
      for (const sub of ['theme', 'size']) {
        if (rand() < 0.5) {
          const t = 2 + Math.floor(rand() * 40);
          top = Math.max(top, t);
          d.field_hlc[`prefs.${sub}`] = stamp(t, node);
          d.prefs[sub] = `${sub}-${node}-${t}`;
        }
      }
      d.updated_hlc = stamp(top, node);
      return d;
    };
    for (let i = 0; i < 300; i++) {
      const [x, y, z] = [random('a'), random('b'), random('c')];
      const ab = mergeRecord(mergeRecord(x, y, SPEC), z, SPEC);
      const ba = mergeRecord(mergeRecord(z, y, SPEC), x, SPEC);
      const cross = mergeRecord(y, mergeRecord(x, z, SPEC), SPEC);
      for (const k of ['name', 'color', 'archived', 'deleted_at', 'prefs', 'field_hlc'] as const) {
        expect(ab[k], `${k} #${i}`).toEqual(ba[k]);
        expect(ab[k], `${k} #${i}`).toEqual(cross[k]);
      }
      // Idempotent.
      expect(mergeRecord(ab, y, SPEC)).toBe(ab);
      void pick;
    }
  });
});

describe('newestStamp', () => {
  it('is the highest stamp of any field', () => {
    const d = doc({ stamps: { name: 3 } });
    d.field_hlc.color = stamp(99);
    expect(newestStamp(d)).toBe(stamp(99));
  });
});

describe('MERGE_SPECS against the database trigger', () => {
  const sql = migration;
  const mutable = (Object.keys(TABLE_KINDS) as (keyof typeof TABLE_KINDS)[]).filter(
    (t) => TABLE_KINDS[t] === 'mutable',
  ) as MutableTableName[];

  it('covers exactly the mutable tables', () => {
    expect(Object.keys(MERGE_SPECS).sort()).toEqual([...mutable].sort());
  });

  it.each(mutable)('%s merges with the trigger’s arguments', (table) => {
    const m = [
      ...sql.matchAll(
        new RegExp(
          `create trigger ${table}_merge before update on public\\.${table}\\s+for each row execute function private\\.merge_mutable\\(([^)]*)\\)`,
          'g',
        ),
      ),
    ].at(-1);
    expect(m, `trigger for ${table}`).toBeDefined();
    const args = [...(m![1] ?? '').matchAll(/'([^']*)'/g)].map((x) => x[1]!);
    const maps = (args[0] ?? '').split(',').filter(Boolean);
    const groups = (args[1] ?? '')
      .split(';')
      .filter(Boolean)
      .map((g) => g.split('+'));
    expect(MERGE_SPECS[table].maps).toEqual(maps);
    expect(MERGE_SPECS[table].groups).toEqual(groups);
  });
});
