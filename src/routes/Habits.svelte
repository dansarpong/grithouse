<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import type { Habit } from '../core';
  import { shortDate } from '../lib/dates';
  import { archivedAt, markColour } from '../lib/habit-look';
  import { habitSub } from '../lib/habit-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const sub = (h: Habit) =>
    habitSub(h, habits.schedulesOf(h.id), habits.today, habits.area(h.area_id)?.name);
  const archivedSub = (h: Habit) => {
    const at = archivedAt(h);
    return `${at ? `Archived ${shortDate(at)}` : 'Archived'} · check-ins kept`;
  };

  const active = $derived(habits.habits.filter((h) => !h.archived));
  const archived = $derived(habits.habits.filter((h) => h.archived));
</script>

{#snippet row(h: Habit, text: string)}
  <a
    class="habit-link"
    href={`/habits/${h.id}`}
    onclick={(e) => router.click(e, `/habits/${h.id}`)}
  >
    <span class="swatch" aria-hidden="true" style:background={markColour(h.color)}></span>
    <span class="habit-link-text">
      <span class="habit-link-name">{h.name}</span>
      <span class="habit-link-sub">{text}</span>
    </span>
    <Icon name="chevron-right" stroke={2} />
  </a>
{/snippet}

{#snippet add()}
  <a
    class="add-btn"
    href="/habits/new"
    aria-label="Add a habit"
    onclick={(e) => router.click(e, '/habits/new')}
  >
    <Icon name="plus" size={22} stroke={2.5} />
  </a>
{/snippet}

<AppShell title="Habits" back={{ label: 'Today', to: '/' }} action={add} wide>
  <div class="habits-body">
    <div class="habit-list">
      <div class="section-head">
        <span class="label">Active</span>{#if active.length}<span class="label muted num">
            {active.length}
          </span>{/if}
      </div>
      {#if active.length === 0}
        <div class="empty-note">
          <span class="empty-note-title">No active habits.</span>
          <span class="empty-note-line">
            Add one with +, or open an archived habit to bring it back.
          </span>
        </div>
      {/if}
      {#each active as h (h.id)}{@render row(h, sub(h))}{/each}
    </div>
    {#if archived.length}
      <div class="habit-list">
        <div class="section-head">
          <span class="label">Archived</span><span class="label muted num">{archived.length}</span>
        </div>
        {#each archived as h (h.id)}{@render row(h, archivedSub(h))}{/each}
      </div>
    {/if}
    <span class="tip">
      Archived habits are off Today and the week strip. Their check-ins are kept. Open one to bring
      it back.
    </span>
  </div>
</AppShell>
