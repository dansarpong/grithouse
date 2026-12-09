<script lang="ts">
  import { onDestroy, tick, untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import {
    MAX_UNIT_LENGTH,
    scheduleInForce,
    type IsoWeekday,
    type ScheduleInput,
    type ScheduleRule,
  } from '../core';
  import { amountError, parseAmount, type AmountError } from '../core/amount-input';
  import { hasCheckins } from '../db/habit-logged';
  import { shortDate } from '../lib/dates';
  import { checklistSub } from '../lib/goal-figure';
  import { fmt } from '../lib/num';
  import { archivedAt, colourOf, HABIT_COLOURS, HABIT_ICONS, iconOf } from '../lib/habit-look';
  import { failureKind, habits } from '../lib/habits.svelte';
  import AreaField from '../components/AreaField.svelte';
  import ReminderNotes from '../components/ReminderNotes.svelte';
  import { DEFAULT_TIME, reminders } from '../lib/reminders.svelte';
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
  // An amount habit (M11): "What counts", the day's target and the unit as typed.
  let counts = $state<'tick' | 'amount'>(habit?.kind === 'quantity' ? 'amount' : 'tick');
  let qtyTarget = $state(inForce?.quantity_target ? String(inForce.quantity_target) : '');
  let qtyUnit = $state(habit?.unit ?? '');
  // The kind can't change once a habit has any check-in; the answer comes from the database.
  let kindLocked = $state<boolean | null>(editingId ? null : false);
  $effect(() => {
    const db = habits.database;
    if (!editingId || !db || kindLocked !== null) return;
    hasCheckins(db, editingId).then(
      (yes) => (kindLocked = yes),
      () => (kindLocked = true),
    );
  });
  let targetError = $state<AmountError>(null);
  let unitError = $state<'empty' | 'long' | null>(null);
  let targetInput: HTMLInputElement | undefined = $state();
  let unitInput: HTMLInputElement | undefined = $state();
  let remindOn = $state(habit?.reminder_enabled ?? false);
  let remTime = $state(habit?.reminder_time ?? DEFAULT_TIME);
  $effect(() => {
    void reminders.use();
  });
  // Any device note from P2-ReminderPermission (the iPhone banner has its own words).
  const deviceLine = $derived(remindOn && !reminders.iphone && reminders.note !== null);
  const goals = habits.activeGoals;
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
  let areaId = $state<string | null>(habit?.area_id ?? null);
  const here = editingId ? (`/habits/${editingId}` as const) : '/habits/new';
  // Back from New area (made from the picker): the fields come back, with the new area chosen.
  // Opened by "+ New habit" on an Amount goal: An amount, the goal's unit, and Back and Save return there.
  const fromGoal = untrack(() => {
    const d = ui.areaDraft;
    return !editingId && d && typeof d.state.newHabitUnit === 'string' ? d : null;
  });
  onDestroy(() => {
    if (fromGoal && ui.areaDraft === fromGoal && router.route !== fromGoal.to) ui.areaDraft = null;
  });
  function restore() {
    const draft = ui.areaDraft?.to === here ? ui.areaDraft.state : null;
    if (ui.areaDraft?.to === here) ui.areaDraft = null;
    if (fromGoal) {
      counts = 'amount';
      qtyUnit = fromGoal.state.newHabitUnit as string;
    }
    if (draft) {
      ({ name, icon, colour, rule, count, days, cue, remindOn, remTime, picked, areaId } =
        draft as {
          name: string;
          icon: string;
          colour: string;
          rule: ScheduleRule;
          count: number;
          days: IsoWeekday[];
          cue: string;
          remindOn: boolean;
          remTime: string;
          picked: string[];
          areaId: string | null;
        });
    }
    if (ui.areaMade) {
      areaId = ui.areaMade;
      ui.areaMade = null;
    }
  }
  restore();
  function newArea() {
    ui.areaDraft = {
      to: here,
      label: editingId ? 'Edit habit' : 'New habit',
      state: { name, icon, colour, rule, count, days, cue, remindOn, remTime, picked, areaId },
    };
    router.go('/areas/new');
  }
  let nameInvalid = $state(false);
  let daysInvalid = $state(false);
  let saving = $state(false);
  let saveError = $state<'full' | 'other' | null>(null);
  let archiveError = $state<'full' | 'other' | null>(null);
  let deleteError = $state<'full' | 'other' | null>(null);
  let nameInput: HTMLInputElement | undefined = $state();
  let daysGroup: HTMLDivElement | undefined = $state();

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
    const amount = counts === 'amount';
    targetError = amount ? amountError(qtyTarget) : null;
    unitError = !amount
      ? null
      : qtyUnit.trim() === ''
        ? 'empty'
        : [...qtyUnit.trim()].length > MAX_UNIT_LENGTH
          ? 'long'
          : null;
    daysInvalid = rule === 'set_days' && days.length === 0;
    if (!nameInvalid && !targetError && !unitError && !daysInvalid) return true;
    await tick();
    (nameInvalid
      ? nameInput
      : targetError
        ? targetInput
        : unitError
          ? unitInput
          : daysGroup
    )?.focus();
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
      // A habit that has check-ins keeps its kind: only its target and unit are edited.
      amount: counts === 'amount' ? { target: parseAmount(qtyTarget), unit: qtyUnit.trim() } : null,
      area_id: areaId,
      reminder: {
        enabled: remindOn,
        time: remindOn ? remTime || DEFAULT_TIME : (habit?.reminder_time ?? null),
      },
      schedule,
    };
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    saving = true;
    saveError = null;
    try {
      if (!(await valid())) return;
      if (editingId && archived) {
        // One write: the edits, a schedule version from today, the links and the return to Today.
        const back = await habits.unarchive(editingId, input(), picked);
        if (!back) throw new Error('The habit is gone');
        ui.showToast(`${back.name} is back on Today`, 'Counts from today');
      } else if (editingId) {
        await habits.update(editingId, input());
        await habits.setHabitGoals(editingId, picked);
      } else await habits.create(input(), picked);
      router.go(fromGoal ? fromGoal.to : '/');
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

  const TARGET_ERRORS: Record<Exclude<AmountError, null>, string> = {
    empty: 'Give a target per day, like 8.',
    low: 'The target must be at least 1.',
    fraction: 'Use a whole number.',
    high: 'The target can be at most 1,000,000.',
  };
  const UNIT_ERRORS = {
    empty: 'Give the unit, like “glasses”.',
    long: 'Keep the unit to 20 characters.',
  } as const;
  const KIND_HINT = {
    tick: 'Tick it once a day when it’s done.',
    amount: 'Log it as you go. The day is done when it reaches the target.',
  } as const;
  const oldCaption = $derived(
    (rule === 'times_per_week'
      ? count === 1
        ? 'Any day counts.'
        : `Any ${count} days count.`
      : rule === 'set_days'
        ? 'Only the days you pick count.'
        : 'Every day of the week counts.') +
      (editingId ? ' Changes apply from today; past weeks keep the schedule they had.' : ''),
  );
  const caption = $derived(
    counts === 'amount'
      ? `Done at ${amountError(qtyTarget) === null ? fmt(parseAmount(qtyTarget)) : qtyTarget.trim()} ${qtyUnit.trim()}, ${
          rule === 'times_per_week'
            ? `on any ${count} days`
            : rule === 'set_days'
              ? 'on the days you pick'
              : 'every day'
        }.${editingId ? ' Changes apply from today; past weeks keep the schedule they had.' : ''}`
      : oldCaption,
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
    back={fromGoal ? { label: fromGoal.label, to: fromGoal.to } : { label: 'Today', to: '/' }}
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
      <div class="field" style="gap: 6px;">
        <span class="field-label" id="he-counts-l">What counts</span>
        {#if kindLocked === true || (editingId && kindLocked === null)}
          <div class="locked-kind">
            <b>{counts === 'amount' ? 'An amount' : 'Done or not'}</b>
          </div>
          <span class="hint">
            A habit with check-ins can’t switch. Make a new habit to count it the other way.
          </span>
        {:else}
          <div role="group" aria-labelledby="he-counts-l" class="segmented two">
            <button
              type="button"
              aria-pressed={counts === 'tick'}
              onclick={() => (counts = 'tick')}
            >
              Done or not
            </button>
            <button
              type="button"
              aria-pressed={counts === 'amount'}
              onclick={() => (counts = 'amount')}
            >
              An amount
            </button>
          </div>
          <span class="hint">{KIND_HINT[counts]}</span>
        {/if}
      </div>
      {#if counts === 'amount'}
        <div class="qty-fields">
          <div class="field qty-target">
            <label for="he-target">Target per day</label>
            <input
              id="he-target"
              class="num"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              aria-invalid={targetError ? 'true' : undefined}
              aria-describedby={targetError ? 'he-target-err' : 'he-target-hint'}
              bind:value={qtyTarget}
              bind:this={targetInput}
              oninput={() => (targetError = null)}
            />
            {#if targetError}
              <FieldError id="he-target-err" text={TARGET_ERRORS[targetError]} />
            {:else}
              <span class="hint" id="he-target-hint">A whole number, 1 to 1,000,000.</span>
            {/if}
          </div>
          <div class="field qty-unit">
            <label for="he-unit">Unit</label>
            <input
              id="he-unit"
              type="text"
              autocomplete="off"
              aria-invalid={unitError ? 'true' : undefined}
              aria-describedby={unitError ? 'he-unit-err' : 'he-unit-hint'}
              bind:value={qtyUnit}
              bind:this={unitInput}
              oninput={() => (unitError = null)}
            />
            {#if unitError}
              <FieldError id="he-unit-err" text={UNIT_ERRORS[unitError]} />
            {:else}
              <span class="hint" id="he-unit-hint">
                Up to 20 characters, shown exactly as you type it, like “glasses” or “min”.
              </span>
            {/if}
          </div>
        </div>
      {/if}
      <AreaField value={areaId} onpick={(id) => (areaId = id)} onnew={newArea} />
      <div class="field" style="gap: 10px;">
        <div class="field" style="gap: 6px;">
          <span class="field-label">How often</span>
          <div role="group" aria-label="How often" class="segmented stack-wide">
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
      <div class="field" style="gap: 0;">
        <div class="switch-row" style="border-bottom: 0; padding: 0;">
          <div class="switch-text">
            <label for="he-remind" id="he-remind-l" class="row-title">Remind me</label>
            <span class="row-sub">On its due days, at a time you pick.</span>
          </div>
          <button
            id="he-remind"
            type="button"
            class="switch"
            role="switch"
            aria-labelledby="he-remind-l"
            aria-checked={remindOn}
            onclick={() => {
              remindOn = !remindOn;
              ui.edited = true;
              if (remindOn) void reminders.wantHere();
            }}
          >
            <span></span>
          </button>
        </div>
      </div>
      {#if remindOn}
        <div class="field">
          <label for="he-time">Time</label>
          <input id="he-time" type="time" class="rem-time num" bind:value={remTime} />
        </div>
        {#if reminders.iphone}
          <ReminderNotes />
        {:else if deviceLine}
          <span class="tip">
            This device can’t show reminders. Fix it in <a
              href="/reminders"
              onclick={(e) => router.click(e, '/reminders')}
            >
              Reminders
            </a>.
          </span>
        {/if}
      {/if}
      <div class="counts-towards phone-only">{@render countsTowards()}</div>
      <div class="editor-actions">
        {#if saveError}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" />
            <span>
              {#if archived}
                {#if saveError === 'full'}
                  This habit wasn’t brought back: this device is out of storage. Free up some space,
                  then tap Unarchive habit again.
                {:else}
                  This habit couldn’t be brought back on this device. Tap Unarchive habit to try
                  again.
                {/if}
              {:else if saveError === 'full'}
                This habit wasn’t saved: this device is out of storage. Free up some space, then tap
                Save again.
              {:else}
                This habit couldn’t be saved on this device. Tap Save to try again.
              {/if}
            </span>
          </div>
        {/if}
        <button
          class="btn btn-primary"
          type="submit"
          style="justify-content: center;"
          aria-busy={saving && archived ? 'true' : undefined}
        >
          <span>
            {archived
              ? saving
                ? 'Unarchiving…'
                : 'Unarchive habit'
              : editingId
                ? 'Save changes'
                : 'Save habit'}
          </span>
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
