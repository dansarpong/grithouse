<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { shortDate } from '../lib/dates';
  import { daysLeftText } from '../lib/deleted-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import type { Habit } from '../core';

  let container: HTMLElement | undefined = $state();

  // Days left count from when the server saw the delete, to the server's now: a wrong phone clock
  // changes neither, and the purge uses the same two times.
  const now = $derived(new Date(Date.now() + habits.serverOffset));
  const when = (h: Habit) =>
    `Habit · deleted ${shortDate(new Date(h.deleted_at!))} · ${daysLeftText(habits.deletedSeen[`habit:${h.id}`] ?? null, now)}`;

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
    {#if habits.deleted.length === 0}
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
        {#each habits.deleted as h (h.id)}
          <div class="deleted-row">
            <div class="deleted-text">
              <span class="deleted-name">{h.name}</span>
              <span class="deleted-sub num">{when(h)}</span>
            </div>
            <button
              type="button"
              class="btn btn-secondary restore"
              data-id={h.id}
              onclick={() => restore(h)}
            >
              <Icon name="restore" size={18} /><span>Restore</span>
            </button>
          </div>
        {/each}
      </div>
      <span class="tip">Restoring brings back its check-ins and schedule too.</span>
    {/if}
  </div>
</AppShell>
