<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import {
    scheduleInForce,
    weeklyProgress,
    type IsoWeekday,
    type ScheduleInput,
    type ScheduleRule,
  } from '../core';
  import { shortDate } from '../lib/dates';
  import { checklistSub } from '../lib/goal-text';
  import { archivedAt, colourOf, HABIT_COLOURS, HABIT_ICONS, iconOf } from '../lib/habit-look';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  const DAYS: { n: IsoWeekday; label: string; name: string }[] = [
    { n: 1, label: 'Mon', name: 'Monday' },
    { n: 2, label: 'Tue', name: 'Tuesday' },
    { n: 3, label: 'Wed', name: 'Wednesday' },
    { n: 4, label: 'Thu', name: 'Thursday' },
    { n: 5, label: 'Fri', name: 'Friday' },
    { n: 6, label: 'Sat', name: 'Saturday' },
    { n: 7, label: 'Sun', name: 'Sunday' },
  ];
  const OFTEN: { rule: ScheduleRule; label: string }[] = [
    { rule: 'daily', label: 'Daily' },
    { rule: 'times_per_week', label: 'Times a week' },
    { rule: 'set_days', label: 'Set days' },
  ];
  const MAX_LENGTH = 200;

  const editingId = router.habitId;
  const habit = editingId ? habits.habit(editingId) : undefined;
  const inForce = habit ? scheduleInForce(habits.schedulesOf(habit.id), habits.today) : null;
  const archived = habit?.archived ?? false;
  const archivedDate = habit && archived ? archivedAt(habit) : null;

  let name = $state(habit?.name ?? '');
  let icon = $state<string>(habit ? iconOf(habit.icon) : HABIT_ICONS[0]);
  let colour = $state<string>(habit ? colourOf(habit.color) : HABIT_COLOURS[0]);
  let rule = $state<ScheduleRule>(inForce?.rule ?? 'daily');
  let count = $state(inForce?.times_per_week ?? 3);
  let days = $state<IsoWeekday[]>(inForce?.days ? [...inForce.days] : [1, 2, 3, 4, 5]);
  let cue = $state(habit?.when_cue ?? '');
  const goals = habits.activeGoals;
  // Links to goals that are no longer open aren't offered here, and saving leaves them as they are.
  const kept = editingId
    ? habits.links
        .filter(
          (l) =>
            l.habit_id === editingId && !l.unlinked_on && !goals.some((g) => g.id === l.goal_id),
        )
        .map((l) => l.goal_id)
    : [];
  const closedLinks = editingId
    ? habits.links
        .filter((l) => l.habit_id === editingId && !l.unlinked_on)
        .flatMap((l) => {
          const g = habits.goal(l.goal_id);
          return g && (g.status === 'achieved' || g.status === 'dropped')
            ? [{ id: l.id, name: g.name, status: g.status }]
            : [];
        })
    : [];
  let picked = $state<string[]>(
    editingId ? habits.goalsOfHabit(editingId).map((g) => g.goal.id) : [],
  );
  let nameInvalid = $state(false);
  let daysInvalid = $state(false);
  let saving = $state(false);
  let saveError = $state<'full' | 'other' | null>(null);
  let archiveError = $state<'full' | 'other' | null>(null);
  let deleteError = $state<'full' | 'other' | null>(null);
  let nameInput: HTMLInputElement | undefined = $state();
  let daysGroup: HTMLDivElement | undefined = $state();

  // Editing a habit that isn't there (an old link, or another account) goes back to Today.
  onMount(() => {
    if (editingId && !habit) router.go('/');
  });

  function toggleDay(n: IsoWeekday) {
    days = days.includes(n) ? days.filter((d) => d !== n) : [...days, n].sort();
    daysInvalid = false;
  }

  function pickRule(next: ScheduleRule) {
    rule = next;
    daysInvalid = false;
  }

  /** Validate on save, never while typing; focus goes to the first field that needs fixing. */
  async function valid(): Promise<boolean> {
    nameInvalid = !name.trim();
    daysInvalid = rule === 'set_days' && days.length === 0;
    if (!nameInvalid && !daysInvalid) return true;
    await tick();
    (nameInvalid ? nameInput : daysGroup)?.focus();
    return false;
  }

  function input() {
    const schedule: ScheduleInput = {
      rule,
      times_per_week: rule === 'times_per_week' ? count : null,
      days: rule === 'set_days' ? days : null,
    };
    return {
      name: name.trim(),
      icon,
      color: colour,
      when_cue: cue.trim() || null,
      schedule,
    };
  }

  /** The week's count for the toast after a habit comes back. */
  function weekLine(id: string): string {
    const p = weeklyProgress(
      habits.schedulesOf(id),
      habits.checkins,
      id,
      habits.today,
      habits.weekStart,
      habits.today,
    );
    return `${p.done} of ${p.target} this week`;
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    saving = true;
    saveError = null;
    try {
      if (!(await valid())) return;
      if (editingId) {
        await habits.update(editingId, input());
        await habits.setHabitGoals(editingId, [...picked, ...kept]);
        if (archived) {
          await habits.setArchived(editingId, false);
          ui.showToast(`${name.trim()} is back on Today`, weekLine(editingId));
        }
      } else await habits.create(input(), picked);
      router.go('/');
    } catch (e) {
      // Nothing was saved and the form keeps every value: Save is the retry.
      saveError = failureKind(e);
    } finally {
      saving = false;
    }
  }

  async function archive() {
    if (!editingId || saving) return;
    saving = true;
    archiveError = null;
    try {
      const id = editingId;
      const done = await habits.setArchived(id, true);
      if (!done) return;
      ui.showToast(`${done.name} archived`, 'Find it in All habits', () => {
        habits.setArchived(id, false).catch((e) => {
          ui.showError(
            `${done.name} is still archived`,
            failureKind(e) === 'full'
              ? 'This device is out of storage. Free up some space, then unarchive it.'
              : 'That change wasn’t saved on this device.',
            { label: 'All habits', to: '/habits' },
          );
        });
      });
      router.go('/');
    } catch (e) {
      archiveError = failureKind(e);
    } finally {
      saving = false;
    }
  }

  /** "Delete habit" is a tombstone: it waits in Recently deleted for 30 days, so it asks nothing. */
  async function remove() {
    if (!editingId || saving) return;
    saving = true;
    deleteError = null;
    try {
      const id = editingId;
      const done = await habits.delete(id);
      if (!done) return;
      ui.showToast(
        `${done.name} deleted`,
        'Restore it from Recently deleted within 30 days',
        () => {
          habits.restore(id).catch((e) => {
            ui.showError(
              `${done.name} is still deleted`,
              failureKind(e) === 'full'
                ? 'This device is out of storage. Free up some space, then restore it.'
                : 'That change wasn’t saved on this device.',
              { label: 'Recently deleted', to: '/settings/deleted' },
            );
          });
        },
      );
      router.go('/habits');
    } catch (e) {
      deleteError = failureKind(e);
    } finally {
      saving = false;
    }
  }

  const caption = $derived(
    (rule === 'times_per_week'
      ? count === 1
        ? 'Any day counts.'
        : `Any ${count} days count.`
      : rule === 'set_days'
        ? 'Only the days you pick count.'
        : 'Every day of the week counts.') +
      (editingId ? ' Changes apply from today; past weeks keep the schedule they had.' : ''),
  );
</script>

{#snippet countsTowardsAside()}
  {@render countsTowards()}
{/snippet}

{#snippet countsTowards()}
  <div class="checklist">
    <div class="section-head">
      <span class="label">Counts towards</span><span class="label muted">optional</span>
    </div>
    {#each goals as g (g.id)}
      <label class="check-row tall">
        <input type="checkbox" bind:group={picked} value={g.id} />
        <span class="check-text">
          <span class="check-name">{g.name}</span>
          <span class="check-sub num">{checklistSub(g, habits.progressOf(g).count)}</span>
        </span>
      </label>
    {:else}
      <div class="empty-note">
        <span class="empty-note-title">No goals yet.</span>
        <span class="empty-note-line">
          Make one and this habit will count towards it from today.
        </span>
      </div>
    {/each}
    {#if goals.length > 0}
      <span class="tip">
        A goal counts this habit’s ticks from the day you link it. Untick a goal and it stops
        counting from today; what it already counted stays.
      </span>
    {/if}
    {#each closedLinks as c (c.id)}
      <span class="tip">
        Also linked to {c.name}, which is {c.status}. It counts again if you reopen the goal.
      </span>
    {/each}
    <div style="padding-top: 6px;">
      <button
        type="button"
        class="btn-text"
        onclick={() => {
          ui.newGoalFor = editingId;
          router.go('/goals/new');
        }}
      >
        + New goal
      </button>
    </div>
  </div>
{/snippet}

{#if !editingId || habit}
  <AppShell
    editor
    aside={countsTowardsAside}
    title={editingId ? 'Edit habit' : 'New habit'}
    back={{ label: 'Today', to: '/' }}
  >
    <form
      class="editor-form page-body"
      novalidate
      onsubmit={save}
      oninput={() => {
        saveError = null;
        archiveError = null;
        deleteError = null;
      }}
    >
      {#if archived}
        <div class="banner plain">
          <Icon name="calendar" />
          <span>
            Archived{archivedDate ? ` on ${shortDate(archivedDate)}` : ''}. It’s off Today; its
            check-ins are kept.
          </span>
        </div>
      {/if}
      <div class="field">
        <label for="he-name">Name</label>
        <input
          id="he-name"
          type="text"
          autocomplete="off"
          maxlength={MAX_LENGTH}
          aria-invalid={nameInvalid ? 'true' : undefined}
          aria-describedby={nameInvalid ? 'he-name-err' : undefined}
          bind:value={name}
          bind:this={nameInput}
          oninput={() => (nameInvalid = false)}
        />
        {#if nameInvalid}
          <FieldError id="he-name-err" text="Give the habit a name, like “Read 20 pages”." />
        {/if}
      </div>
      <div class="field">
        <span class="field-label">Icon and colour</span>
        <div role="group" aria-label="Icon" class="swatches icons">
          {#each HABIT_ICONS as i (i)}
            <button
              type="button"
              aria-label={i}
              aria-pressed={icon === i}
              onclick={() => (icon = i)}
            >
              <Icon name={i as IconName} />
            </button>
          {/each}
        </div>
        <div role="group" aria-label="Colour" class="swatches colours">
          {#each HABIT_COLOURS as c (c)}
            <button
              type="button"
              aria-label={c}
              aria-pressed={colour === c}
              onclick={() => (colour = c)}
            >
              <span style:background={`var(--gh-habit-${c})`}></span>
            </button>
          {/each}
        </div>
      </div>
      <div class="field" style="gap: 10px;">
        <div class="field" style="gap: 6px;">
          <span class="field-label">How often</span>
          <div role="group" aria-label="How often" class="segmented">
            {#each OFTEN as o (o.rule)}
              <button type="button" aria-pressed={rule === o.rule} onclick={() => pickRule(o.rule)}>
                {o.label}
              </button>
            {/each}
          </div>
        </div>
        {#if rule === 'times_per_week'}
          <div class="stepper">
            <span class="num">{count} {count === 1 ? 'time' : 'times'} a week</span>
            <div>
              <button
                type="button"
                aria-label="Fewer"
                onclick={() => (count = Math.max(1, count - 1))}
              >
                <Icon name="minus" stroke={2.5} />
              </button>
              <button
                type="button"
                aria-label="More"
                onclick={() => (count = Math.min(7, count + 1))}
              >
                <Icon name="plus" stroke={2.5} />
              </button>
            </div>
          </div>
        {:else if rule === 'set_days'}
          <div class="day-toggles-wrap">
            <div
              role="group"
              aria-label="Days"
              class="day-toggles"
              class:invalid={daysInvalid}
              tabindex="-1"
              aria-describedby={daysInvalid ? 'he-days-err' : undefined}
              bind:this={daysGroup}
            >
              {#each DAYS as d (d.n)}
                <button
                  type="button"
                  aria-label={d.name}
                  aria-pressed={days.includes(d.n)}
                  onclick={() => {
                    toggleDay(d.n);
                    saveError = null;
                  }}
                >
                  {d.label}
                </button>
              {/each}
            </div>
          </div>
          {#if daysInvalid}
            <FieldError id="he-days-err" text="Pick at least one day, or choose Daily." />
          {/if}
        {/if}
        <span class="hint">{caption}</span>
      </div>
      <div class="field">
        <label for="he-when">When will you do it?</label>
        <input
          id="he-when"
          type="text"
          autocomplete="off"
          maxlength={MAX_LENGTH}
          placeholder="After I… / At… / When…"
          aria-describedby="he-when-hint"
          bind:value={cue}
        />
        <span class="hint" id="he-when-hint">
          Optional. A clear “when” makes a habit far more likely to happen.
        </span>
      </div>
      <div class="counts-towards phone-only">{@render countsTowards()}</div>
      <div class="editor-actions">
        {#if saveError}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" />
            <span>
              {#if saveError === 'full'}
                This habit wasn’t saved: this device is out of storage. Free up some space, then tap
                Save again.
              {:else}
                This habit couldn’t be saved on this device. Tap Save to try again.
              {/if}
            </span>
          </div>
        {/if}
        <button class="btn btn-primary" type="submit" style="justify-content: center;">
          <span>{archived ? 'Unarchive habit' : editingId ? 'Save changes' : 'Save habit'}</span>
        </button>
        {#if editingId && !archived}
          {#if archiveError}
            <div class="banner plain fail-banner" role="alert">
              <Icon name="alert" />
              <span>
                {#if archiveError === 'full'}
                  This habit wasn’t archived: this device is out of storage. Free up some space,
                  then try again.
                {:else}
                  This habit couldn’t be archived on this device. Tap Archive habit to try again.
                {/if}
              </span>
            </div>
          {/if}
          <button class="btn-text" type="button" onclick={archive}>Archive habit</button>
        {:else if editingId}
          {#if deleteError}
            <div class="banner plain fail-banner" role="alert">
              <Icon name="alert" />
              <span>
                {#if deleteError === 'full'}
                  This habit wasn’t deleted: this device is out of storage. Free up some space, then
                  try again.
                {:else}
                  This habit couldn’t be deleted on this device. Tap Delete habit to try again.
                {/if}
              </span>
            </div>
          {/if}
          <button class="btn-text" type="button" onclick={remove}>Delete habit</button>
        {/if}
      </div>
    </form>
  </AppShell>
{/if}
