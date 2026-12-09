import { createRecord, setDeleted, updateRecord, type Area, type RecordContext } from '../core';
import {
  AREA_ICONS,
  MAX_AREAS,
  MAX_AREA_NAME,
  areaNameError,
  movedOrder,
  nextAreaOrder,
  restoredName,
  sortAreas,
} from '../core/areas';
import type { GritDb } from './schema';
import { writeRecord } from './write';

export interface AreaInput {
  name: string;
  icon: string;
}

export interface AreaData {
  /** Live areas in the order of their rings. */
  areas: Area[];
  /** Deleted areas, for Recently deleted. */
  deleted: Area[];
}

const codePoints = (text: string) => [...text].length;

export async function loadAreaData(db: GritDb): Promise<AreaData> {
  const all = await db.area.toArray();
  return {
    areas: sortAreas(all.filter((a) => !a.deleted_at)),
    deleted: all.filter((a) => !!a.deleted_at),
  };
}

/** Mirrors the screen's checks, so a bad write fails here rather than stalling the sync queue. */
function assertValid(live: readonly Area[], input: AreaInput, exceptId: string | null): void {
  const name = input.name.trim();
  if (name === '') throw new RangeError('An area needs a name');
  if (codePoints(name) > MAX_AREA_NAME) throw new RangeError('The name is too long');
  if (areaNameError(live, name, exceptId) === 'taken') throw new RangeError('The name is taken');
  if (!(AREA_ICONS as readonly string[]).includes(input.icon))
    throw new RangeError('That icon is not one of the set');
}

export async function createArea(db: GritDb, ctx: RecordContext, input: AreaInput): Promise<Area> {
  return db.transaction('rw', [db.area, db.outbox, db.meta], async () => {
    const live = (await db.area.toArray()).filter((a) => !a.deleted_at);
    if (live.length >= MAX_AREAS) throw new RangeError('At most 8 areas');
    assertValid(live, input, null);
    return writeRecord(db, ctx, 'area', () => {
      const record = createRecord<Area>(ctx, {
        name: input.name.trim(),
        icon: input.icon,
        sort_order: nextAreaOrder(live),
      });
      return { record, fields: Object.keys(record.field_hlc) };
    });
  });
}

export async function updateArea(
  db: GritDb,
  ctx: RecordContext,
  id: string,
  input: AreaInput,
): Promise<Area | null> {
  return db.transaction('rw', [db.area, db.outbox, db.meta], async () => {
    const all = await db.area.toArray();
    const current = all.find((a) => a.id === id);
    if (!current || current.deleted_at) return null;
    assertValid(
      all.filter((a) => !a.deleted_at),
      input,
      id,
    );
    return writeRecord(db, ctx, 'area', () =>
      updateRecord(ctx, current, { name: input.name.trim(), icon: input.icon }),
    );
  });
}

/** Move an area one place up or down the rings; false when it can't move that way. */
export async function moveArea(
  db: GritDb,
  ctx: RecordContext,
  id: string,
  by: -1 | 1,
): Promise<boolean> {
  return db.transaction('rw', [db.area, db.outbox, db.meta], async () => {
    const live = sortAreas((await db.area.toArray()).filter((a) => !a.deleted_at));
    const index = live.findIndex((a) => a.id === id);
    if (index < 0) return false;
    const order = movedOrder(live, index, by);
    if (order === null) return false;
    await writeRecord(db, ctx, 'area', () =>
      updateRecord(ctx, live[index]!, { sort_order: order }),
    );
    return true;
  });
}

/** Tombstone an area. Its habits and goals keep the id and read as "no area" until it is restored. */
export async function deleteArea(db: GritDb, ctx: RecordContext, id: string): Promise<Area | null> {
  return db.transaction('rw', [db.area, db.outbox, db.meta], async () => {
    const current = await db.area.get(id);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'area',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

/** Bring a deleted area back, with the habits and goals that still name it. A full list can't take it, and a taken name becomes the first free "<Name> 2". */
export async function restoreArea(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<Area | null> {
  return db.transaction('rw', [db.area, db.outbox, db.meta], async () => {
    const all = await db.area.toArray();
    const current = all.find((a) => a.id === id);
    if (!current || !current.deleted_at) return null;
    if (all.filter((a) => !a.deleted_at).length >= MAX_AREAS)
      throw new RangeError('At most 8 areas');
    const name = restoredName(
      all.filter((a) => !a.deleted_at),
      current.name,
    );
    return writeRecord(db, ctx, 'area', () => {
      const renamed = name === current.name ? null : updateRecord(ctx, current, { name });
      return {
        record: setDeleted(ctx, renamed?.record ?? current, null),
        fields: renamed ? [...renamed.fields, 'deleted_at'] : ['deleted_at'],
      };
    });
  });
}
