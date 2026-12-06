<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { scheduleInForce, type Habit, type HabitSchedule } from '../core';
  import { shortDate } from '../lib/dates';
  import { archivedAt, markColour } from '../lib/habit-look';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  /** "Daily", "3 times a week", "Mon–Fri" or "Tue, Thu". */
  function scheduleText(versions: HabitSchedule[]): string {
    const rule =
      scheduleInForce(versions, habits.today) ??
      [...versions].sort((a, b) => (a.effective_from < b.effective_from ? 1 : -1))[0];
    if (!rule || rule.rule === 'daily') return 'Daily';
    if (rule.rule === 'times_per_week') {
      const n = rule.times_per_week ?? 1;
      return `${n} ${n === 1 ? 'time' : 'times'} a week`;
    }
    const days = [...(rule.days ?? [])].sort();
    const run = days.length >= 3 && days.every((d, i) => i === 0 || d === days[i - 1]! + 1);
    const name = (d: number) => DAY_NAMES[d - 1]!;
    return run ? `${name(days[0]!)}–${name(days[days.length - 1]!)}` : days.map(name).join(', ');
  }

  const sub = (h: Habit) => {
    const text = scheduleText(habits.schedulesOf(h.id));
    return h.when_cue ? `${text} · ${h.when_cue}` : text;
  };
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
