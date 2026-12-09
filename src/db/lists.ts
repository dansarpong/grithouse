import {
  createRecord,
  MAP_FIELDS,
  settingsId,
  setDeleted,
  updateRecord,
  type Change,
  type ListItem,
  type ListItemStatus,
  type ListKind,
  type LocalDate,
  type RecordContext,
} from '../core';
import { assertFinishedOn, assertListInput, lastOrder, LISTS_PREF } from '../core/lists';
import { createSettings } from '../core/settings';
import type { GritDb } from './schema';
import { writeRecord } from './write';

export interface ListData {
  items: ListItem[];
  deleted: ListItem[];
}

/** Every item of both lists: live ones, and those deleted inside their 30 days. */
export async function loadLists(db: GritDb): Promise<ListData> {
  const all = await db.list_item.toArray();
  return { items: all.filter((i) => !i.deleted_at), deleted: all.filter((i) => !!i.deleted_at) };
}

export interface ListItemInput {
  title: string;
  note: string | null;
  status: ListItemStatus;
  /** Only for Finished: today or an earlier day. */
  finished_on?: LocalDate | null;
}

function finishedFor(input: ListItemInput, today: LocalDate): LocalDate | null {
  if (input.status !== 'finished') return null;
  const on = input.finished_on ?? today;
  assertFinishedOn(on, today);
  return on;
}

/** The group `status+finished_on` is decided by status's stamp, so a change to either stamps both. */
function stampGroup(change: Change<ListItem>): Change<ListItem> {
  const { fields, record } = change;
  if (!fields.includes('status') && !fields.includes('finished_on')) return change;
  const stamp = fields.includes('status')
    ? record.field_hlc.status!
    : record.field_hlc.finished_on!;
  const field_hlc = { ...record.field_hlc, status: stamp, finished_on: stamp };
  const all = new Set([...fields, 'status', 'finished_on']);
  return { record: { ...record, field_hlc }, fields: [...all] };
}

/** A new item goes last in its section. */
export async function createListItem(
  db: GritDb,
  ctx: RecordContext,
  list: ListKind,
  input: ListItemInput,
  today: LocalDate,
): Promise<ListItem> {
  assertListInput(input);
  const finished_on = finishedFor(input, today);
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const sort_order = lastOrder(
      await db.list_item.filter((i) => !i.deleted_at).toArray(),
      list,
      input.status,
    );
    return writeRecord(db, ctx, 'list_item', () => ({
      record: createRecord<ListItem>(ctx, {
        list,
        title: input.title.trim(),
        note: input.note?.trim() ? input.note : null,
        status: input.status,
        finished_on,
        sort_order,
      }),
      fields: ['*'],
    }));
  });
}

/** Save the form. Moving to another section puts the item last there. Saving a deleted item restores it. */
export async function updateListItem(
  db: GritDb,
  ctx: RecordContext,
  id: string,
  input: ListItemInput,
  today: LocalDate,
): Promise<ListItem | null> {
  assertListInput(input);
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const current = await db.list_item.get(id);
    if (!current) return null;
    const revive = !!current.deleted_at;
    const moved = input.status !== current.status;
    const finished_on =
      input.status === 'finished' && !moved && input.finished_on === undefined
        ? current.finished_on
        : finishedFor(input, today);
    const order = moved
      ? lastOrder(
          (await db.list_item.filter((i) => !i.deleted_at).toArray()).filter((i) => i.id !== id),
          current.list,
          input.status,
        )
      : current.sort_order;
    return writeRecord(db, ctx, 'list_item', () => {
      const base = revive ? setDeleted(ctx, current, null) : current;
      const next = stampGroup(
        updateRecord(ctx, base, {
          title: input.title.trim(),
          note: input.note?.trim() ? input.note : null,
          status: input.status,
          finished_on,
          sort_order: order,
        }),
      );
      return revive ? { record: next.record, fields: ['deleted_at', ...next.fields] } : next;
    });
  });
}

/** Put an item back where it was (Undo of a move): section, finished day and place. */
export async function putListItemBack(
  db: GritDb,
  ctx: RecordContext,
  before: Pick<ListItem, 'id' | 'status' | 'finished_on' | 'sort_order'>,
): Promise<ListItem | null> {
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const current = await db.list_item.get(before.id);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'list_item', () =>
      stampGroup(
        updateRecord(ctx, current, {
          status: before.status,
          finished_on: before.finished_on,
          sort_order: before.sort_order,
        }),
      ),
    );
  });
}

/** Reorder: only the item's place changes. */
export async function setListOrder(
  db: GritDb,
  ctx: RecordContext,
  id: string,
  sort_order: number,
): Promise<ListItem | null> {
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const current = await db.list_item.get(id);
    if (!current || current.deleted_at) return null;
    return writeRecord(db, ctx, 'list_item', () => updateRecord(ctx, current, { sort_order }));
  });
}

export async function deleteListItem(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<ListItem | null> {
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const current = await db.list_item.get(id);
    if (!current || current.deleted_at) return null;
    return writeRecord(
      db,
      ctx,
      'list_item',
      () => ({
        record: setDeleted(ctx, current, new Date().toISOString()),
        fields: ['deleted_at'],
      }),
      'delete',
    );
  });
}

export async function restoreListItem(
  db: GritDb,
  ctx: RecordContext,
  id: string,
): Promise<ListItem | null> {
  return db.transaction('rw', [db.list_item, db.outbox, db.meta], async () => {
    const current = await db.list_item.get(id);
    if (!current || !current.deleted_at) return null;
    return writeRecord(db, ctx, 'list_item', () => ({
      record: setDeleted(ctx, current, null),
      fields: ['deleted_at'],
    }));
  });
}

/** Turn Reading and Ideas on or off for the account: one prefs key, stamped on its own so it merges per key. */
export async function setListsOn(db: GritDb, ctx: RecordContext, on: boolean): Promise<void> {
  await db.transaction('rw', [db.user_settings, db.outbox, db.meta], async () => {
    const row = await db.user_settings.get(settingsId(ctx.userId));
    await writeRecord(db, ctx, 'user_settings', () => {
      const base = row ?? createSettings(ctx.userId, ctx.deviceId);
      const change = updateRecord(
        ctx,
        base,
        { prefs: { ...base.prefs, [LISTS_PREF]: on } },
        { maps: MAP_FIELDS.user_settings },
      );
      return row ? change : { record: change.record, fields: Object.keys(change.record.field_hlc) };
    });
  });
}
