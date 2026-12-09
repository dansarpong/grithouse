<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import AreaField from '../components/AreaField.svelte';
  import Icon from '../components/Icon.svelte';
  import { isRealDate, MAX_DATE, MAX_TARGET, MAX_UNIT, MIN_DATE, type GoalInput } from '../db';
  import { readBack } from '../lib/goal-guide-text';
  import { scheduleText, weeklyTargetText } from '../lib/habit-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import type { GoalType } from '../core';

  const MAX_LENGTH = 200;
  const editingId = router.goalEditing ? router.goalId : null;
  const goal = editingId ? habits.goal(editingId) : undefined;
  const candidates = habits.habits.filter((h) => !h.archived);

  let name = $state(goal?.name ?? '');
  let type = $state<Extract<GoalType, 'total' | 'consistency'>>(
    goal?.type === 'consistency' ? 'consistency' : 'total',
  );
  let target = $state(goal ? String(goal.target) : '');
  let starts = $state(goal?.starts_on ?? '');
  let ends = $state(goal?.ends_on ?? '');
  let unit = $state(goal?.unit ?? '');
  let picked = $state<string[]>(
    goal ? habits.habitsOfGoal(goal.id).map((h) => h.id) : ui.newGoalFor ? [ui.newGoalFor] : [],
  );
  // A goal's area starts as its first ticked habit's and follows it until one is picked here.
  let areaPicked = $state<string | null>(goal?.area_id ?? null);
  let areaTouched = $state(!!goal);
  const here = editingId ? (`/goals/${editingId}/edit` as const) : '/goals/new';
  function restore() {
    const draft = ui.areaDraft?.to === here ? ui.areaDraft.state : null;
    ui.areaDraft = null;
    if (draft) {
      ({ name, type, target, starts, ends, unit, picked, areaPicked, areaTouched } = draft as {
        name: string;
        type: 'total' | 'consistency';
        target: string;
        starts: string;
        ends: string;
        unit: string;
        picked: string[];
        areaPicked: string | null;
        areaTouched: boolean;
      });
    }
    if (ui.areaMade) {
      areaPicked = ui.areaMade;
      areaTouched = true;
      ui.areaMade = null;
    }
  }
  restore();
  const firstArea = $derived(candidates.find((h) => picked.includes(h.id))?.area_id ?? null);
  const areaId = $derived(areaTouched ? areaPicked : firstArea);
  function newArea() {
    ui.areaDraft = {
      to: here,
      label: editingId ? 'Edit goal' : 'New goal',
      state: {
        name,
        type,
        target,
        starts,
        ends,
        unit,
        picked,
        areaPicked: areaId,
        areaTouched: true,
      },
    };
    router.go('/areas/new');
  }
  let nameInvalid = $state(false);
  let targetInvalid = $state(false);
  let startsError = $state('');
  let endsError = $state('');
  let saving = $state(false);
  let nameError = $state('');
  let saveError = $state<'full' | 'other' | null>(null);
  const locked = $derived(!!goal && habits.movesOf(goal.id).length > 0);
  let nameInput: HTMLInputElement | undefined = $state();
  let targetInput: HTMLInputElement | undefined = $state();
  let startsInput: HTMLInputElement | undefined = $state();
  let endsInput: HTMLInputElement | undefined = $state();
  /** A date field holds something half-typed (its bound value is empty then). */
  let startsPartial = $state(false);
  let endsPartial = $state(false);

  onMount(() => {
    ui.newGoalFor = null;
    if (goal && starts && ends && dateOk(starts) && dateOk(ends) && ends < starts)
      endsError = END_BEFORE;
  });

  $effect(() => {
    if (endsError === END_BEFORE && !(starts && ends && ends < starts)) endsError = '';
  });

  const targetNumber = $derived(Number(target.trim()));
  const dateOk = (d: string) => isRealDate(d) && d >= MIN_DATE && d <= MAX_DATE;
  const TYPES = [
    {
      type: 'total',
      title: 'Total',
      text: 'Adds up ticks.',
      example: 'Workout ticked 3 times this week: +3.',
    },
    {
      type: 'consistency',
      title: 'Consistency',
      text: 'Adds up weeks.',
      example: 'Code for an hour hits its 4 a week: that week +1.',
    },
  ] as const;
  const HINT_TOTAL = 'How many ticks in all, from every habit above.';
  const HINT_CONSISTENCY =
    'How many weeks should count. A week counts when any one habit above hits its own weekly target.';
  const targetValid = $derived(
    /^\d+$/.test(target.trim()) && targetNumber >= 1 && targetNumber <= MAX_TARGET,
  );
  const unitWord = $derived(
    type === 'consistency'
      ? targetValid && targetNumber === 1
        ? 'week'
        : 'weeks'
      : unit.trim() || (targetValid && targetNumber === 1 ? 'tick' : 'ticks'),
  );
  const pickedNames = $derived(candidates.filter((h) => picked.includes(h.id)).map((h) => h.name));
  const back = $derived(
    readBack(
      {
        type,
        target: targetValid ? targetNumber : null,
        starts: dateOk(starts) ? starts : null,
        ends: dateOk(ends) ? ends : null,
        today: habits.today,
        weekStart: habits.weekStart,
        editing: !!goal,
        count: goal ? (habits.movesOf(goal.id).at(-1)?.total ?? 0) : 0,
        datesBad:
          startsPartial ||
          endsPartial ||
          (!!starts && !dateOk(starts)) ||
          (!!ends && !dateOk(ends)),
      },
      pickedNames,
      type === 'total' ? unit.trim() : '',
    ),
  );
  const END_BEFORE = 'The end can’t be before the start.';
  const DATE_RANGE = 'Enter a date from 2000 to 9999.';
  const DATE_UNFINISHED = 'Finish the date, or clear it.';
  const NAME_EMPTY = 'Give the goal a name, like “Get fit by March”.';

  /** Validate on save, never while typing; focus goes to the first field that needs fixing. */
  async function valid(): Promise<boolean> {
    const length = [...name.trim()].length;
    nameInvalid = length === 0 || length > MAX_LENGTH;
    nameError = length === 0 ? NAME_EMPTY : 'Keep the name to 200 characters.';
    targetInvalid = !/^\d+$/.test(target.trim()) || targetNumber < 1 || targetNumber > MAX_TARGET;
    const unfinished = (el?: HTMLInputElement) => !!el?.validity.badInput;
    startsError = unfinished(startsInput)
      ? DATE_UNFINISHED
      : starts && !dateOk(starts)
        ? DATE_RANGE
        : '';
    endsError = unfinished(endsInput)
      ? DATE_UNFINISHED
      : ends && !dateOk(ends)
        ? DATE_RANGE
        : !startsError && starts && ends && ends < starts
          ? END_BEFORE
          : '';
    if (!nameInvalid && !targetInvalid && !startsError && !endsError) return true;
    await tick();
    (nameInvalid
      ? nameInput
      : targetInvalid
        ? targetInput
        : startsError
          ? startsInput
          : endsInput
    )?.focus();
    return false;
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    saving = true;
    saveError = null;
    try {
      if (!(await valid())) return;
      const input: GoalInput = {
        name: name.trim(),
        type,
        target: targetNumber,
        starts_on: starts || null,
        ends_on: ends || null,
        unit: type === 'total' ? unit.trim() || null : null,
        area_id: areaId,
      };
      if (editingId) {
        await habits.updateGoal(editingId, input, picked);
        router.go(`/goals/${editingId}`);
      } else {
        const made = await habits.createGoal(input, picked);
        router.go(made ? `/goals/${made.id}` : '/goals');
      }
    } catch (e) {
      saveError = failureKind(e);
    } finally {
      saving = false;
    }
  }
</script>

{#snippet habitsFeed()}
  <div class="checklist">
    <div class="section-head">
      <span class="label">Habits that feed it</span><span class="label muted">optional</span>
    </div>
    {#each candidates as h (h.id)}
      <label class="check-row tall">
        <input type="checkbox" bind:group={picked} value={h.id} />
        <span class="check-text">
          <span class="check-name">{h.name}</span>
          <span class="check-sub num">
            {type === 'consistency'
              ? weeklyTargetText(habits.schedulesOf(h.id), habits.today)
              : scheduleText(habits.schedulesOf(h.id), habits.today)}
          </span>
        </span>
      </label>
    {:else}
      <div class="empty-note">
        <span class="empty-note-title">No habits yet.</span>
        <span class="empty-note-line">
          Add one from Today, then link it here or from its editor.
        </span>
      </div>
    {/each}
    {#if candidates.length > 0}
      <span class="tip">
        A habit counts from the day you link it. Untick one and it stops counting from today; what
        it already counted stays.
      </span>
    {/if}
  </div>
{/snippet}

{#snippet guide()}
  <div class="read-back" aria-live="polite">
    <span class="label">This goal</span>
    {#each back.lines as line, n (n)}
      {#if back.warn && n === back.lines.length - 1}
        <p class="warn"><Icon name="alert" size={16} stroke={2} /><span>{line}</span></p>
      {:else}
        <p class:lead={n === 0}>{line}</p>
      {/if}
    {/each}
  </div>
{/snippet}

{#if !editingId || goal}
  <AppShell
    editor
    aside={guide}
    title={editingId ? 'Edit goal' : 'New goal'}
    back={{ label: 'Goals', to: editingId ? `/goals/${editingId}` : '/goals' }}
  >
    <form class="editor-form page-body" novalidate onsubmit={save}>
      <div class="field">
        <label for="ge-name">Goal</label>
        <input
          id="ge-name"
          type="text"
          autocomplete="off"
          aria-invalid={nameInvalid ? 'true' : undefined}
          aria-describedby={nameInvalid ? 'ge-name-err' : undefined}
          bind:value={name}
          bind:this={nameInput}
          oninput={() => (nameInvalid = false)}
        />
        {#if nameInvalid}<FieldError id="ge-name-err" text={nameError} />{/if}
      </div>
      <div class="field type-block" style="gap: 10px;">
        {#if locked}
          <div class="field" style="gap: 6px;">
            <span class="field-label">How habits count</span>
            <div class="locked-type">
              <Icon name="lock" size={16} stroke={2} />
              <span>
                <b>{type === 'total' ? 'Total' : 'Consistency'}</b>
                <span class="num">
                  {type === 'total'
                    ? 'Each tick adds 1'
                    : 'Each week a habit hits its target counts 1'}
                </span>
              </span>
            </div>
            <span class="hint">
              Locked once something has counted. To count another way, start a new goal.
            </span>
          </div>
        {:else}
          <div class="field" style="gap: 6px;">
            <span class="field-label">How habits count</span>
            <div role="group" aria-label="How habits count" class="segmented two type-seg">
              <button
                type="button"
                aria-pressed={type === 'total'}
                onclick={() => (type = 'total')}
              >
                Total
              </button>
              <button
                type="button"
                aria-pressed={type === 'consistency'}
                onclick={() => (type = 'consistency')}
              >
                Consistency
              </button>
            </div>
          </div>
          <div class="type-cells">
            {#each TYPES as t (t.type)}
              <div class:on={type === t.type}>
                <b>{t.title}</b>
                <span class="what">{t.text}</span>
                <span class="example">{t.example}</span>
              </div>
            {/each}
          </div>
          <div role="group" aria-label="How habits count" class="type-cards">
            {#each TYPES as t (t.type)}
              <button type="button" aria-pressed={type === t.type} onclick={() => (type = t.type)}>
                <b>{t.title}</b>
                <span class="what">{t.text}</span>
                <span class="example">{t.example}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      {@render habitsFeed()}
      <AreaField
        value={areaId}
        onpick={(id) => {
          areaPicked = id;
          areaTouched = true;
        }}
        onnew={newArea}
      />
      <div class="field">
        <label for="ge-target">Target</label>
        <div class="suffix">
          <input
            id="ge-target"
            class="num"
            type="text"
            inputmode="numeric"
            autocomplete="off"
            aria-invalid={targetInvalid ? 'true' : undefined}
            aria-describedby={targetInvalid
              ? 'ge-target-u ge-target-err'
              : 'ge-target-u ge-target-hint'}
            bind:value={target}
            bind:this={targetInput}
            oninput={() => (targetInvalid = false)}
          />
          <span class="suffix-word" id="ge-target-u">{unitWord}</span>
        </div>
        {#if targetInvalid}
          <FieldError id="ge-target-err" text="Enter a whole number from 1 to 1,000,000." />
        {:else}
          <span class="hint" id="ge-target-hint">
            {type === 'total' ? HINT_TOTAL : HINT_CONSISTENCY}
          </span>
        {/if}
      </div>
      {#if type === 'total'}
        <div class="field">
          <label for="ge-unit">Unit</label>
          <input
            id="ge-unit"
            type="text"
            autocomplete="off"
            maxlength={MAX_UNIT}
            aria-describedby="ge-unit-hint"
            bind:value={unit}
          />
          <span class="hint" id="ge-unit-hint">
            What one tick is, like “workouts”. Empty: “ticks”.
          </span>
        </div>
      {/if}
      <div class="two-fields">
        <div class="field">
          <label for="ge-start">Starts</label>
          <input
            id="ge-start"
            type="date"
            min="2000-01-01"
            max="9999-12-31"
            aria-invalid={startsError ? 'true' : undefined}
            aria-describedby={startsError ? 'ge-start-err' : 'ge-start-hint'}
            bind:value={starts}
            bind:this={startsInput}
            oninput={(e) => {
              startsError = '';
              startsPartial = e.currentTarget.validity.badInput;
            }}
          />
          {#if startsError}
            <FieldError id="ge-start-err" text={startsError} />
          {:else}
            <span class="hint" id="ge-start-hint">Optional. Empty: it counts from now.</span>
          {/if}
        </div>
        <div class="field">
          <label for="ge-end">Ends</label>
          <input
            id="ge-end"
            type="date"
            min="2000-01-01"
            max="9999-12-31"
            aria-invalid={endsError ? 'true' : undefined}
            aria-describedby={endsError ? 'ge-end-err' : 'ge-end-hint'}
            bind:value={ends}
            bind:this={endsInput}
            oninput={(e) => {
              endsError = '';
              endsPartial = e.currentTarget.validity.badInput;
            }}
          />
          {#if endsError}
            <FieldError id="ge-end-err" text={endsError} />
          {:else}
            <span class="hint" id="ge-end-hint">Optional. Empty: no end date.</span>
          {/if}
        </div>
      </div>
      <div class="phone-only">{@render guide()}</div>
      <div class="editor-actions">
        {#if saveError}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" />
            <span>
              {#if saveError === 'full'}
                This goal wasn’t saved: this device is out of storage. Free up some space, then tap
                Save again.
              {:else}
                This goal couldn’t be saved on this device. Tap Save to try again.
              {/if}
            </span>
          </div>
        {/if}
        <button class="btn btn-primary" type="submit" style="justify-content: center;">
          <span>{editingId ? 'Save changes' : 'Create goal'}</span>
        </button>
      </div>
    </form>
  </AppShell>
{/if}
