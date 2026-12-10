import { liveQuery, type Subscription } from 'dexie';
import { settingsId, type ListItem, type ListItemStatus, type ListKind } from '../core';
import { LISTS_PREF, sectionItems } from '../core/lists';
import {
  createListItem,
  deleteListItem,
  putListItemBack,
  restoreListItem,
  setListsOn,
  setListOrder,
  updateListItem,
  type ListItemInput,
} from '../db/lists';
import { auth } from './auth.svelte';
import { habits } from './habits.svelte';

/** Reading and Ideas (M13): the items, and whether the account has the lists turned on. Loaded with the screens that use it. */
class ListsStore {
  /** The items and the account's settings have been read. */
  settled = $state(false);
  /** The Add sheet's text while the Leave without saving? question is up: Keep editing hands it back. */
  draft: { title: string; note: string; where: ListItemStatus; finishedOn: string } | null = null;
  /** Reading and Ideas is on (`prefs.module_lists`, off by default). */
  on = $state(false);
  items = $state.raw<ListItem[]>([]);
  deleted = $state.raw<ListItem[]>([]);

  private db: unknown = null;
  private userId = '';
  private subs: Subscription[] = [];
  private gotSettings = false;
  private gotItems = false;

  /** Open for this account's database: idempotent, and starts over when the account or database changes. */
  use(): void {
    const db = habits.database;
    const id = auth.identity?.id;
    if (!db || !id) return;
    if (this.db === db && this.userId === id) return;
    this.reset();
    this.db = db;
    this.userId = id;
    const done = () => {
      if (this.gotSettings && this.gotItems) this.settled = true;
    };
    this.subs = [
      liveQuery(() => db.user_settings.get(settingsId(id))).subscribe({
        next: (row) => {
          this.on = !row?.deleted_at && row?.prefs?.[LISTS_PREF] === true;
          this.gotSettings = true;
          done();
        },
        error: () => {},
      }),
      liveQuery(() => db.list_item.toArray()).subscribe({
        next: (rows) => {
          this.items = rows.filter((r) => !r.deleted_at);
          this.deleted = rows.filter((r) => !!r.deleted_at);
          this.gotItems = true;
          done();
        },
        error: () => {},
      }),
    ];
  }

  reset(): void {
    for (const s of this.subs) s.unsubscribe();
    this.subs = [];
    this.db = null;
    this.userId = '';
    this.settled = false;
    this.gotSettings = false;
    this.gotItems = false;
    this.on = false;
    this.items = [];
    this.deleted = [];
  }

  get(id: string): ListItem | undefined {
    return this.items.find((i) => i.id === id);
  }

  deletedItem(id: string): ListItem | undefined {
    return this.deleted.find((i) => i.id === id);
  }

  section(list: ListKind, status: ListItem['status']): ListItem[] {
    return sectionItems(this.items, list, status);
  }

  async setOn(on: boolean): Promise<void> {
    await habits.enqueue((db, ctx) => setListsOn(db, ctx, on), true);
  }

  async add(list: ListKind, input: ListItemInput): Promise<ListItem> {
    const made = await habits.enqueue(
      (db, ctx) => createListItem(db, ctx, list, input, habits.today),
      true,
    );
    return made!;
  }

  async save(id: string, input: ListItemInput): Promise<ListItem | null> {
    return (
      (await habits.enqueue((db, ctx) => updateListItem(db, ctx, id, input, habits.today), true)) ??
      null
    );
  }

  async putBack(before: Pick<ListItem, 'id' | 'status' | 'finished_on' | 'sort_order'>) {
    return (await habits.enqueue((db, ctx) => putListItemBack(db, ctx, before), true)) ?? null;
  }

  async order(id: string, sort_order: number): Promise<ListItem | null> {
    return (await habits.enqueue((db, ctx) => setListOrder(db, ctx, id, sort_order), true)) ?? null;
  }

  async remove(id: string): Promise<ListItem | null> {
    return (await habits.enqueue((db, ctx) => deleteListItem(db, ctx, id), true)) ?? null;
  }

  async restore(id: string): Promise<ListItem | null> {
    return (await habits.enqueue((db, ctx) => restoreListItem(db, ctx, id), true)) ?? null;
  }
}

export const lists = new ListsStore();
