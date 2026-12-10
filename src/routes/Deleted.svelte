<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { shortDate } from '../lib/dates';
  import { daysLeftText } from '../lib/deleted-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { journal } from '../lib/journal.svelte';
  import { lists } from '../lib/lists.svelte';
  import { rowDate } from '../lib/journal-text';
  import { ui } from '../lib/ui.svelte';
  import type { Area, Goal, Habit, JournalEntry, ListItem, Project, Task } from '../core';
  import { listName } from '../core/lists';

  let container: HTMLElement | undefined = $state();

  $effect(() => {
    if (habits.ready) {
      journal.use();
      lists.use();
    }
  });

  $effect(() => {
    const want = ui.focusDeleted;
    if (!want || !container) return;
    const id = want.split(':')[1];
    void tick().then(() => {
      const button = [...container!.querySelectorAll<HTMLButtonElement>('button.restore')].find(
        (b) => b.dataset.id === id,
      );
      if (button) {
        button.focus();
        ui.focusDeleted = null;
      }
    });
  });

  // Days left count from when the server saw the delete, to the server's now: a wrong phone clock
  // changes neither, and the purge uses the same two times.
  const now = $derived(new Date(Date.now() + habits.serverOffset));
  type Row =
    | { kind: 'habit'; item: Habit }
    | { kind: 'goal'; item: Goal }
    | { kind: 'area'; item: Area }
    | { kind: 'task'; item: Task }
    | { kind: 'project'; item: Project }
    | { kind: 'journal_entry'; item: JournalEntry }
    | { kind: 'list_item'; item: ListItem };
  const entryName = (e: JournalEntry) => {
    const title = journal.get(e.id)?.text?.title.trim();
    return title || `Journal entry · ${rowDate(e.local_date)}`;
  };
  const nameOf = (r: Row) =>
    r.kind === 'journal_entry'
      ? entryName(r.item)
      : r.kind === 'task' || r.kind === 'list_item'
        ? r.item.title
        : r.item.name;
  const rows = $derived<Row[]>(
    [
      ...habits.deleted.map((item): Row => ({ kind: 'habit', item })),
      ...habits.deletedGoals.map((item): Row => ({ kind: 'goal', item })),
      ...habits.deletedAreas.map((item): Row => ({ kind: 'area', item })),
      ...habits.deletedProjects.map((item): Row => ({ kind: 'project', item })),
      ...habits.deletedTasks.map((item): Row => ({ kind: 'task', item })),
      ...journal.storedDeleted.map((item): Row => ({ kind: 'journal_entry', item })),
      ...lists.deleted.map((item): Row => ({ kind: 'list_item', item })),
    ].sort((a, b) => (a.item.deleted_at! < b.item.deleted_at! ? 1 : -1)),
  );
  const left = (r: Row) => daysLeftText(habits.deletedSeen[`${r.kind}:${r.item.id}`] ?? null, now);
  const when = (r: Row) => {
    if (r.kind === 'task') return `Task · ${left(r)}`;
    if (r.kind === 'area') return `Area · ${left(r)}`;
    if (r.kind === 'journal_entry') return `Journal · ${left(r)}`;
    if (r.kind === 'list_item') return `${listName(r.item.list)} · ${left(r)}`;
    if (r.kind === 'project') {
      const n = habits.allTasks.filter((t) => t.project_id === r.item.id).length;
      return `Project · ${n} ${n === 1 ? 'task' : 'tasks'} · ${left(r)}`;
    }
    return legacyWhen(r);
  };
  const legacyWhen = (r: Row & { kind: 'habit' | 'goal' }) =>
    `${r.kind === 'habit' ? 'Habit' : 'Goal'} · deleted ${shortDate(new Date(r.item.deleted_at!))} · ${daysLeftText(habits.deletedSeen[`${r.kind}:${r.item.id}`] ?? null, now)}`;

  async function restoreEntry(e: JournalEntry) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === e.id);
    const name = entryName(e);
    // Restoring needs no key (it only clears the delete): locked, the title isn't known (#133).
    const locked = journal.phase !== 'unlocked';
    try {
      const done = await journal.restore(e.id);
      if (!done)
        ui.showError(`${name} can’t be restored`, 'Its 30 days ran out, so it’s gone for good.');
      else if (locked) ui.showToast('Journal entry restored', 'Back in Journal');
      else ui.showToast(`${name} restored`, 'Back in Journal');
      await refocus(at);
    } catch (err) {
      ui.showError(
        `${name} is still deleted`,
        failureKind(err) === 'full'
          ? 'This device is out of storage. Free up some space, then tap Restore again.'
          : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }

  async function restoreItem(i: ListItem) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === i.id);
    try {
      const done = await lists.restore(i.id);
      if (!done) {
        ui.showError(`${i.title} can’t be restored`, 'Its 30 days ran out, so it’s gone for good.');
      } else {
        ui.showToast(
          `${i.title} restored`,
          lists.on ? `Back in ${listName(i.list)}` : 'Reading and Ideas is off.',
        );
      }
      await refocus(at);
    } catch (e) {
      ui.showError(
        `${i.title} is still deleted`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then tap Restore again.'
          : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }

  async function restoreOther(r: Row & { kind: 'task' | 'project' }) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === r.item.id);
    try {
      const done =
        r.kind === 'task'
          ? await habits.restoreTask(r.item.id)
          : await habits.restoreProject(r.item.id);
      if (!done) {
        ui.showError(
          `${nameOf(r)} can’t be restored`,
          'Its 30 days ran out, so it’s gone for good.',
        );
      } else {
        ui.showToast(`${nameOf(r)} restored`, backIn(r, done));
      }
      await refocus(at);
    } catch (e) {
      ui.showError(
        `${nameOf(r)} wasn’t restored`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then tap Restore again.'
          : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }

  function backIn(r: Row & { kind: 'task' | 'project' }, done: Task | Project): string {
    if (r.kind === 'task') {
      const project = (done as Task).project_id
        ? habits.project((done as Task).project_id!)
        : undefined;
      return project ? `Back in ${project.name}` : 'Back in the Inbox';
    }
    const n = habits.tasks.filter((t) => t.project_id === r.item.id).length;
    return n === 0
      ? 'Back in Projects'
      : `Back in Projects with its ${n} ${n === 1 ? 'task' : 'tasks'}`;
  }

  async function restoreArea(a: Area) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === a.id);
    try {
      const m = await import('../lib/area-write');
      const done = await m.bringBackArea(a.id);
      if (!done) {
        ui.showError(`${a.name} can’t be restored`, 'Its 30 days ran out, so it’s gone for good.');
        await refocus(at);
        return;
      }
      ui.showToast(
        `${done.name} restored`,
        done.name === a.name
          ? 'Back in Areas'
          : `Renamed ${done.name}: you already have a ${a.name}.`,
      );
      await refocus(at);
    } catch (e) {
      ui.showError(
        `${a.name} wasn’t restored`,
        e instanceof RangeError
          ? `You have 8 areas, the most there can be. Delete one, then restore ${a.name}.`
          : failureKind(e) === 'full'
            ? 'This device is out of storage. Free up some space, then tap Restore again.'
            : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }

  async function restoreGoal(g: Goal) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === g.id);
    try {
      const done = await habits.restoreGoal(g.id);
      if (!done) {
        ui.showError(`${g.name} can’t be restored`, 'Its 30 days ran out, so it’s gone for good.');
        await refocus(at);
        return;
      }
      ui.showToast(
        `${done.name} restored`,
        done.status === 'dropped'
          ? 'Back in Goals, dropped'
          : done.status === 'achieved'
            ? 'Back in Goals, achieved'
            : 'Back in Goals',
      );
      await refocus(at);
    } catch (e) {
      ui.showError(
        `${g.name} is still deleted`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then tap Restore again.'
          : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }

  // The row is gone: focus goes to the next Restore, or the heading when none is left.
  async function refocus(at: number) {
    await tick();
    const next = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    (next[Math.min(at, next.length - 1)] ?? document.querySelector<HTMLElement>('h1'))?.focus();
  }

  async function restore(h: Habit) {
    const buttons = [...(container?.querySelectorAll<HTMLButtonElement>('button.restore') ?? [])];
    const at = buttons.findIndex((b) => b.dataset.id === h.id);
    try {
      const done = await habits.restore(h.id);
      if (!done) {
        // Already purged (P1-DeletedStates slice 08): the row leaves, and nothing can bring it back.
        await habits.reload();
        // Another tab may have restored it first: then the row just leaves.
        if (!habits.habits.some((x) => x.id === h.id))
          ui.showError(
            `${h.name} can’t be restored`,
            'Its 30 days ran out, so it’s gone for good.',
          );
        await refocus(at);
        return;
      }
      ui.showToast(
        `${done.name} restored`,
        done.archived ? 'Back in All habits, archived' : 'Back on Today',
      );
      await refocus(at);
    } catch (e) {
      ui.showError(
        `${h.name} is still deleted`,
        failureKind(e) === 'full'
          ? 'This device is out of storage. Free up some space, then tap Restore again.'
          : 'That change wasn’t saved on this device. Tap Restore to try again.',
      );
    }
  }
</script>

<AppShell title="Recently deleted" back={{ label: 'Settings', to: '/settings' }} sub wide>
  <div
    class="page-body list-column"
    style="display: flex; flex-direction: column; gap: 16px;"
    bind:this={container}
  >
    {#if rows.length === 0}
      <div class="empty-note">
        <span class="empty-note-title">Nothing deleted.</span>
        <span class="empty-note-line">
          Deleted items stay here for 30 days, on every device, then they’re gone for good.
        </span>
      </div>
    {:else}
      <p class="body">
        Deleted items stay here for 30 days, on every device, then they’re gone for good.
      </p>
      <div class="deleted-list">
        {#each rows as r (r.kind + r.item.id)}
          <div class="deleted-row">
            <div class="deleted-text">
              <span class="deleted-name">{nameOf(r)}</span>
              <span class="deleted-sub num">{when(r)}</span>
            </div>
            <button
              type="button"
              class="btn btn-secondary restore"
              data-id={r.item.id}
              onclick={() =>
                r.kind === 'habit'
                  ? restore(r.item)
                  : r.kind === 'goal'
                    ? restoreGoal(r.item)
                    : r.kind === 'area'
                      ? restoreArea(r.item)
                      : r.kind === 'journal_entry'
                        ? restoreEntry(r.item)
                        : r.kind === 'list_item'
                          ? restoreItem(r.item)
                          : restoreOther(r)}
            >
              <Icon name="restore" size={18} /><span>Restore</span>
            </button>
          </div>
        {/each}
      </div>
      <span class="tip">
        Restoring brings it back exactly as it was, with its history and links.
      </span>
    {/if}
  </div>
</AppShell>
