<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import { endName, startName } from '../lib/week-text';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import { MAX_AREAS } from '../core/areas';
  import { areaSubline } from '../lib/freeze-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  let limit = $state(false);
  let limitLine: HTMLElement | undefined = $state();
  let moving = false;

  const counts = (id: string) => ({
    habits: habits.habits.filter((h) => !h.archived && h.area_id === id).length,
    goals: habits.goals.filter((g) => g.area_id === id).length,
  });

  async function add() {
    if (habits.areas.length >= MAX_AREAS) {
      limit = true;
      await tick();
      limitLine?.focus();
      return;
    }
    router.go('/areas/new');
  }

  async function move(id: string, by: -1 | 1, opener: HTMLElement) {
    if (moving) return;
    moving = true;
    try {
      const m = await import('../lib/area-write');
      const done = await m.shiftArea(id, by);
      if (done === null)
        ui.showError(
          'The order wasn’t saved',
          'That change wasn’t saved on this device. Try again.',
        );
      await tick();
      const again = document.querySelector<HTMLButtonElement>(
        `[data-move="${id}-${by}"]:not(:disabled)`,
      );
      (again ?? opener).focus();
    } finally {
      moving = false;
    }
  }
</script>

{#snippet addBtn()}
  <button type="button" class="add-btn" aria-label="New area" onclick={add}>
    <Icon name="plus" size={22} stroke={2.5} />
  </button>
{/snippet}

<AppShell title="Areas" back={{ label: 'Settings', to: '/settings' }} sub action={addBtn} wide>
  <div class="page-body areas-body">
    {#if habits.areas.length === 0}
      <div class="empty-note">
        <span class="empty-note-title">No areas yet.</span>
        <span class="empty-note-line">
          An area groups habits, like Health or Craft, and gives them a score each week.
        </span>
      </div>
      <a
        class="btn btn-primary"
        href="/areas/new"
        style="align-self: flex-start;"
        onclick={(e) => router.click(e, '/areas/new')}
      >
        <Icon name="plus" size={18} /><span>New area</span>
      </a>
    {:else}
      <p class="body">
        Each area scores its habits every week, {startName(habits.weekStart, habits.today)} to {endName(
          habits.weekStart,
          habits.today,
        )}. Its ring on Today shows how this week is going.
      </p>
      <div class="area-list">
        {#each habits.areas as a, i (a.id)}
          {@const n = counts(a.id)}
          <div class="row-box">
            <div class="area-row">
              <a
                class="area-link"
                href="/areas/{a.id}/edit"
                onclick={(e) => router.click(e, `/areas/${a.id}/edit`)}
              >
                <Icon name={a.icon as IconName} size={20} stroke={2} />
                <span class="area-text">
                  <span class="area-name">{a.name}</span>
                  <span class="area-sub">{areaSubline(n.habits, n.goals)}</span>
                </span>
              </a>
              <span class="area-moves">
                <button
                  type="button"
                  class="move-btn"
                  aria-label="Move {a.name} up"
                  data-move="{a.id}--1"
                  disabled={i === 0}
                  onclick={(e) => move(a.id, -1, e.currentTarget)}
                >
                  <Icon name="up" size={18} stroke={2} />
                </button>
                <button
                  type="button"
                  class="move-btn"
                  aria-label="Move {a.name} down"
                  data-move="{a.id}-1"
                  disabled={i === habits.areas.length - 1}
                  onclick={(e) => move(a.id, 1, e.currentTarget)}
                >
                  <Icon name="down" size={18} stroke={2} />
                </button>
              </span>
            </div>
          </div>
        {/each}
      </div>
      {#if limit}
        <span class="tip" tabindex="-1" role="status" bind:this={limitLine}>
          You have 8 areas, the most there can be. Delete one to add another.
        </span>
      {:else}
        <span class="tip">Up to 8 areas. The order here is the order of the rings.</span>
      {/if}
    {/if}
  </div>
</AppShell>
