<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import AreaField from '../components/AreaField.svelte';
  import Icon from '../components/Icon.svelte';
  import { isRealDate, MAX_DATE, MAX_TARGET, MAX_UNIT, MIN_DATE, type GoalInput } from '../db';
  import { equalWeights, runFitsDates, weightsError } from '../core/goal-types';
  import { readBack, readBackTyped, type GuideItem } from '../lib/goal-guide-text';
  import { archivedOn } from '../lib/archived';
  import { dayMonth } from '../lib/dates';
  import { scheduleText, weeklyTargetText } from '../lib/habit-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import { scheduleInForce, type GoalType, type Habit } from '../core';
  import { sameUnit } from '../core/amount-input';

  type EditorType = Extract<GoalType, 'total' | 'consistency' | 'amount' | 'streak' | 'mixed'>;
  const MAX_LENGTH = 200;
  const editingId = router.goalEditing ? router.goalId : null;
  const goal = editingId ? habits.goal(editingId) : undefined;
  const candidates = habits.habits.filter((h) => !h.archived);
  const servedBy = (id: string | null) =>
    habits.projects.filter((p) => !!id && p.goal_id === id).map((p) => p.id);

  let name = $state(goal?.name ?? '');
  let type = $state<EditorType>((goal?.type as EditorType | undefined) ?? 'total');
  let target = $state(goal && goal.type !== 'mixed' ? String(goal.target) : '');
  let starts = $state(goal?.starts_on ?? '');
  let ends = $state(goal?.ends_on ?? '');
  let unit = $state(goal?.unit ?? '');
  let picked = $state<string[]>(
    goal ? habits.habitsOfGoal(goal.id).map((h) => h.id) : ui.newGoalFor ? [ui.newGoalFor] : [],
  );
  let projectIds = $state<string[]>(servedBy(goal?.id ?? null));
  let weightText = $state<Record<string, string>>({});
  // A goal's area starts as its first ticked habit's and follows it until one is picked here.
  let areaPicked = $state<string | null>(goal?.area_id ?? null);
  let areaTouched = $state(!!goal);
  const here = editingId ? (`/goals/${editingId}/edit` as const) : '/goals/new';
  const label = editingId ? 'Edit goal' : 'New goal';
  const snapshot = () => ({
    name,
    type,
    target,
    starts,
    ends,
    unit,
    picked,
    projectIds,
    weightText,
    areaPicked,
    areaTouched,
  });
  function restore() {
    const draft = ui.areaDraft?.to === here ? ui.areaDraft.state : null;
    ui.areaDraft = null;
    if (draft)
      ({
        name,
        type,
        target,
        starts,
        ends,
        unit,
        picked,
        projectIds,
        weightText,
        areaPicked,
        areaTouched,
      } = draft as ReturnType<typeof snapshot>);
    const known = (draft as { knownHabits?: string[] } | null)?.knownHabits;
    if (known) {
      const made = habits.habits.find(
        (h) =>
          !known.includes(h.id) &&
          !h.archived &&
          h.kind === 'quantity' &&
          sameUnit(h.unit ?? '', unit),
      );
      if (made) picked = [...picked, made.id];
    }
    if (ui.areaMade) {
      areaPicked = ui.areaMade;
      areaTouched = true;
      ui.areaMade = null;
    }
    if (ui.projectMade) {
      projectIds = [...projectIds, ui.projectMade];
      ui.projectMade = null;
      fromProject = true;
    }
  }
  let fromProject = false;
  restore();
  const firstArea = $derived(candidates.find((h) => picked.includes(h.id))?.area_id ?? null);
  const areaId = $derived(areaTouched ? areaPicked : firstArea);
  function newArea() {
    ui.areaDraft = {
      to: here,
      label,
      state: { ...snapshot(), areaPicked: areaId, areaTouched: true },
    };
    router.go('/areas/new');
  }

  // What a Mixed goal counts: projects first, then the ticked habits, each with a weight.
  const mixedHabits = $derived(habits.habits.filter((h) => picked.includes(h.id)));
  interface Item extends GuideItem {
    id: string;
    sub: string;
  }
  const items = $derived.by((): Item[] => {
    const out: Item[] = [];
    for (const id of projectIds) {
      const p = habits.project(id);
      if (!p) continue;
      const n = habits.allTasks.filter((t) => !t.deleted_at && t.project_id === id).length;
      out.push({
        id,
        name: p.name,
        kind: 'project',
        sub: `Project · ${n} ${n === 1 ? 'task' : 'tasks'}`,
      });
    }
    for (const h of mixedHabits) {
      const on = archivedOn(h);
      out.push({
        id: h.id,
        name: h.name,
        kind: 'habit',
        sub: h.archived
          ? `Habit · archived${on ? ` ${dayMonth(on)}` : ''}`
          : `Habit · ${scheduleText(habits.schedulesOf(h.id), habits.today)}`,
      });
    }
    return out;
  });
  const equalAt = (at: number) => String(equalWeights(items.length)[at]);
  function equalize() {
    const w: Record<string, string> = {};
    items.forEach((i, at) => (w[i.id] = equalAt(at)));
    weightText = w;
  }
  let equalNote = $state(false);
  let lastKey = untrack(() => items.map((i) => i.id).join());
  untrack(() => {
    if (type !== 'mixed') return;
    const fresh: Record<string, string> = { ...weightText };
    items.forEach((i, at) => {
      fresh[i.id] ??=
        goal?.weights?.[i.id] !== undefined ? String(goal.weights[i.id]) : equalAt(at);
    });
    weightText = fresh;
  });
  $effect(() => {
    const key = items.map((i) => i.id).join();
    untrack(() => {
      if (key === lastKey) return;
      lastKey = key;
      if (type !== 'mixed') return;
      equalize();
      equalNote = true;
    });
  });
  onMount(() => {
    if (fromProject) {
      equalize();
      equalNote = true;
    }
  });
  const weightTexts = $derived(items.map((i) => weightText[i.id] ?? ''));
  const weightSum = $derived(
    weightTexts.reduce((s, t) => s + (/^\d+$/.test(t.trim()) ? Number(t) : 0), 0),
  );
  const allEqual = $derived(weightTexts.every((t) => t.trim() === weightTexts[0]?.trim()));
  let weightProblem = $state<'whole' | 'zero' | null>(null);
  let itemsProblem = $state(false);
  let unitProblem = $state(false);
  let runProblem = $state('');
  let addButton: HTMLButtonElement | undefined = $state();
  let unitInput: HTMLInputElement | undefined = $state();

  function openProjects(opener: HTMLElement) {
    ui.projects = {
      goalId: editingId,
      selected: projectIds,
      onsave: (ids) => {
        const kept = projectIds.filter((id) => ids.includes(id));
        projectIds = [...kept, ...ids.filter((id) => !kept.includes(id))];
        itemsProblem = false;
      },
      onnew: () => {
        ui.areaDraft = {
          to: here,
          label,
          state: { ...snapshot(), areaPicked: areaId, areaTouched: true },
        };
        router.go('/projects/new');
      },
    };
    ui.toggle('projects', opener);
  }
  async function removeProject(id: string) {
    const at = items.findIndex((i) => i.id === id);
    projectIds = projectIds.filter((x) => x !== id);
    await tick();
    const inputs = document.querySelectorAll<HTMLInputElement>('.weight-row input');
    (inputs[at] ?? addButton)?.focus();
  }

  const TYPES: { type: EditorType; title: string; text: string; example: string }[] = [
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
    {
      type: 'amount',
      title: 'Amount',
      text: 'Adds up an amount.',
      example: 'Meditate logs 20 min today: +20.',
    },
    {
      type: 'streak',
      title: 'Run',
      text: 'The longest run of days.',
      example: 'Meditate done 12 days in a row: 12.',
    },
    {
      type: 'mixed',
      title: 'Mixed',
      text: 'Habits and projects, as a percentage.',
      example: 'Half the tasks done and most due days kept: about 60%.',
    },
  ];
  const typeInfo = $derived(TYPES.find((t) => t.type === type)!);

  /** Why a habit can't feed this goal, or null when it can. */
  function reason(h: Habit): string | null {
    const word = unit.trim();
    if (type === 'amount') {
      if (!word) return 'Type the unit above first.';
      if (h.kind !== 'quantity') return `Counts ticks, not ${word}`;
      if (!sameUnit(h.unit ?? '', word)) return `Counts ${h.unit}, not ${word}`;
    }
    if (type === 'streak') {
      const rule = scheduleInForce(habits.schedulesOf(h.id), habits.today)?.rule;
      if (rule === 'times_per_week')
        return `${scheduleText(habits.schedulesOf(h.id), habits.today)}: any days, so it can’t make a run`;
    }
    return null;
  }
  function pickType(next: EditorType) {
    if (next === type) return;
    type = next;
    target = '';
    unit = '';
    runProblem = '';
    unitProblem = false;
    targetInvalid = false;
    picked = picked.filter((id) => {
      const h = habits.habit(id);
      return !!h && !reason(h);
    });
    if (next === 'mixed') {
      lastKey = items.map((i) => i.id).join();
      equalize();
      equalNote = false;
    }
    itemsProblem = false;
  }
  function unitInputChanged() {
    unitProblem = false;
    picked = picked.filter((id) => {
      const h = habits.habit(id);
      return !!h && !reason(h);
    });
  }
  const amountFits = $derived(
    candidates.filter((h) => type === 'amount' && unit.trim() && !reason(h)).length,
  );
  function newHabit() {
    ui.areaDraft = {
      to: here,
      label,
      state: {
        ...snapshot(),
        areaPicked: areaId,
        areaTouched,
        newHabitUnit: unit.trim(),
        knownHabits: habits.habits.map((h) => h.id),
      },
    };
    router.go('/habits/new');
  }

  let nameInvalid = $state(false);
  let targetInvalid = $state(false);
  let startsError = $state('');
  let endsError = $state('');
  let saving = $state(false);
  let nameError = $state('');
  let saveError = $state<'full' | 'other' | null>(null);
  const locked = $derived.by(() => {
    if (!goal) return false;
    const t = habits.typed[goal.id];
    if (goal.type === 'amount' || goal.type === 'streak' || goal.type === 'mixed')
      return (
        !!t &&
        ((t.amount?.length ?? 0) > 0 ||
          (t.run?.moves.length ?? 0) > 0 ||
          !!t.mixed?.items.some((i) => i.done > 0 && i.state !== 'deleted'))
      );
    return habits.movesOf(goal.id).length > 0;
  });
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
  const HINT_TOTAL = 'How many ticks in all, from every habit above.';
  const HINT_CONSISTENCY =
    'How many weeks should count. A week counts when any one habit above hits its own weekly target.';
  const HINT_AMOUNT = 'How much in all, from every habit above. A whole number, 1 to 1,000,000.';
  const HINT_RUN = 'The longest run to reach, in days.';
  const HINT_UNIT_AMOUNT =
    'What it counts, like “minutes”. Only amount habits that count in it can feed this goal.';
  const RUN_CAPTION =
    'A day joins the run when every habit ticked here that was due that day is done. Days with nothing due are skipped.';
  const targetValid = $derived(
    /^\d+$/.test(target.trim()) && targetNumber >= 1 && targetNumber <= MAX_TARGET,
  );
  const unitWord = $derived(
    type === 'streak'
      ? 'days in a row'
      : type === 'consistency'
        ? targetValid && targetNumber === 1
          ? 'week'
          : 'weeks'
        : unit.trim() ||
          (type === 'amount' ? '' : targetValid && targetNumber === 1 ? 'tick' : 'ticks'),
  );
  const pickedNames = $derived(candidates.filter((h) => picked.includes(h.id)).map((h) => h.name));
  const guideBase = $derived({
    target: targetValid ? targetNumber : null,
    starts: dateOk(starts) ? starts : null,
    ends: dateOk(ends) ? ends : null,
    today: habits.today,
    weekStart: habits.weekStart,
    editing: !!goal,
    count: goal
      ? (habits.movesOf(goal.id).at(-1)?.total ?? habits.typed[goal.id]?.progress.count ?? 0)
      : 0,
    datesBad:
      startsPartial || endsPartial || (!!starts && !dateOk(starts)) || (!!ends && !dateOk(ends)),
  });
  const back = $derived(
    type === 'total' || type === 'consistency'
      ? readBack({ ...guideBase, type }, pickedNames, type === 'total' ? unit.trim() : '')
      : readBackTyped(
          { ...guideBase, type, unit: unit.trim(), weights: weightTexts },
          type === 'mixed'
            ? items
            : mixedHabits.map((h) => ({ name: h.name, kind: 'habit' as const })),
        ),
  );
  const END_BEFORE = 'The end can’t be before the start.';
  const DATE_RANGE = 'Enter a date from 2000 to 9999.';
  const DATE_UNFINISHED = 'Finish the date, or clear it.';
  const NAME_EMPTY = 'Give the goal a name, like “Get fit by March”.';
  const END_NEEDED = 'Give an end date: habits count against their due days up to it.';
  const NO_ITEMS = 'Pick a habit or a project for it to count.';
  const runWindow = $derived(
    runFitsDates(
      targetNumber,
      dateOk(starts) && starts ? starts : null,
      dateOk(ends) && ends ? ends : null,
    ),
  );

  /** Validate on save, never while typing; focus goes to the first field that needs fixing. */
  async function valid(): Promise<boolean> {
    const length = [...name.trim()].length;
    nameInvalid = length === 0 || length > MAX_LENGTH;
    nameError = length === 0 ? NAME_EMPTY : 'Keep the name to 200 characters.';
    unitProblem = type === 'amount' && unit.trim() === '';
    targetInvalid =
      type !== 'mixed' &&
      (!/^\d+$/.test(target.trim()) || targetNumber < 1 || targetNumber > MAX_TARGET);
    runProblem =
      type === 'streak' && !targetInvalid && !runWindow.fits
        ? `That run is longer than the goal’s dates: ${targetNumber.toLocaleString('en-GB')} days won’t fit in ${runWindow.days.toLocaleString('en-GB')}.`
        : '';
    itemsProblem = type === 'mixed' && items.length === 0;
    weightProblem = type === 'mixed' && items.length > 0 ? weightsError(weightTexts) : null;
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
          : type === 'mixed' && !ends
            ? END_NEEDED
            : '';
    if (
      !nameInvalid &&
      !unitProblem &&
      !targetInvalid &&
      !runProblem &&
      !itemsProblem &&
      !weightProblem &&
      !startsError &&
      !endsError
    )
      return true;
    await tick();
    (nameInvalid
      ? nameInput
      : unitProblem
        ? unitInput
        : targetInvalid || runProblem
          ? targetInput
          : itemsProblem
            ? addButton
            : weightProblem
              ? document.querySelector<HTMLInputElement>('.weight-row input')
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
        target: type === 'mixed' ? 100 : targetNumber,
        starts_on: starts || null,
        ends_on: ends || null,
        unit: type === 'total' || type === 'amount' ? unit.trim() || null : null,
        area_id: areaId,
        ...(type === 'mixed'
          ? { weights: Object.fromEntries(items.map((i) => [i.id, Number(weightText[i.id])])) }
          : {}),
      };
      let id = editingId;
      if (editingId) await habits.updateGoal(editingId, input, picked);
      else id = (await habits.createGoal(input, picked))?.id ?? null;
      if (id && type === 'mixed') await setProjects(id);
      router.go(id ? `/goals/${id}` : '/goals');
    } catch (e) {
      saveError = failureKind(e);
    } finally {
      saving = false;
    }
  }

  /** A Mixed goal's projects are the ones whose own Goal is this goal: set on Save, cleared when removed. */
  async function setProjects(goalId: string) {
    for (const p of habits.projects) {
      const now = projectIds.includes(p.id);
      if (now && p.goal_id !== goalId)
        await habits.updateProject(p.id, { name: p.name, goal_id: goalId, status: p.status });
      else if (!now && p.goal_id === goalId)
        await habits.updateProject(p.id, { name: p.name, goal_id: null, status: p.status });
    }
  }
</script>

{#snippet habitsFeed()}
  <div class="checklist">
    <div class="section-head">
      <span class="label">Habits that feed it</span><span class="label muted">optional</span>
    </div>
    {#each candidates as h (h.id)}
      {@const why = reason(h)}
      <label class="check-row tall" class:off={!!why}>
        <input type="checkbox" bind:group={picked} value={h.id} disabled={!!why} />
        <span class="check-text">
          <span class="check-name">{h.name}</span>
          <span class="check-sub num">
            {#if why}
              {why}
            {:else if type === 'consistency'}
              {weeklyTargetText(habits.schedulesOf(h.id), habits.today)}
            {:else if h.kind === 'quantity'}
              {habits.targetOf(h.id, habits.today)}
              {h.unit} a day · {scheduleText(habits.schedulesOf(h.id), habits.today)}
            {:else}
              {scheduleText(habits.schedulesOf(h.id), habits.today)}
            {/if}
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
    {#if type === 'amount' && unit.trim() && candidates.length > 0 && amountFits === 0}
      <div class="empty-note">
        <span class="empty-note-title">No amount habit counts in {unit.trim()} yet.</span>
        <button type="button" class="btn-text" onclick={newHabit}>+ New habit</button>
      </div>
    {/if}
    {#if candidates.length > 0}
      <span class="tip">
        {#if type === 'streak'}
          {RUN_CAPTION}
        {:else}
          A habit counts from the day you link it. Untick one and it stops counting from today; what
          it already counted stays.
        {/if}
      </span>
    {/if}
  </div>
{/snippet}

{#snippet weightsList()}
  <div class="weights">
    <div class="section-head"><span class="label">What counts, and how much</span></div>
    {#each items as it (it.id)}
      <div class="weight-row">
        <span class="check-text">
          <span class="check-name">{it.name}</span>
          <span class="check-sub num">{it.sub}</span>
        </span>
        <label class="num">
          <span>Weight</span>
          <input
            inputmode="numeric"
            autocomplete="off"
            aria-label="Weight for {it.name}"
            aria-invalid={weightProblem ? 'true' : undefined}
            bind:value={weightText[it.id]}
            oninput={() => {
              weightProblem = null;
              equalNote = false;
            }}
          />
        </label>
        {#if it.kind === 'project'}
          <button
            type="button"
            class="remove"
            aria-label="Remove {it.name}"
            onclick={() => removeProject(it.id)}
          >
            <Icon name="close" size={18} stroke={2} />
          </button>
        {/if}
      </div>
    {/each}
    {#if weightProblem}
      <FieldError
        id="ge-weights-err"
        text={weightProblem === 'whole'
          ? 'Use a whole number from 0 to 100.'
          : 'At least one weight must be above 0.'}
      />
    {/if}
    {#if itemsProblem}<FieldError id="ge-items-err" text={NO_ITEMS} />{/if}
    {#if items.length > 0}
      <div class="weights-foot num" aria-live="polite">
        <span class:muted={weightSum === 100}>
          {#if equalNote}
            Weights are equal again.
          {:else if weightSum === 100}
            Weights add up to 100.
          {:else}
            Weights add up to {weightSum}. Each counts as its share of {weightSum}.
          {/if}
        </span>
        {#if !allEqual}
          <button
            type="button"
            class="btn-text"
            onclick={() => {
              equalize();
              equalNote = true;
              weightProblem = null;
            }}
          >
            Make equal
          </button>
        {/if}
      </div>
    {/if}
    {#if habits.prefs.tasks}
      <button
        type="button"
        class="btn-text"
        style="align-self: flex-start;"
        bind:this={addButton}
        onclick={(e) => openProjects(e.currentTarget)}
      >
        + Add a project
      </button>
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

{#snippet targetField()}
  <div class="field">
    <label for="ge-target">Target</label>
    <div class="suffix">
      <input
        id="ge-target"
        class="num"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        aria-invalid={targetInvalid || runProblem ? 'true' : undefined}
        aria-describedby={targetInvalid || runProblem
          ? 'ge-target-u ge-target-err'
          : 'ge-target-u ge-target-hint'}
        bind:value={target}
        bind:this={targetInput}
        oninput={() => {
          targetInvalid = false;
          runProblem = '';
        }}
      />
      <span class="suffix-word" id="ge-target-u">{unitWord}</span>
    </div>
    {#if targetInvalid}
      <FieldError id="ge-target-err" text="Enter a whole number from 1 to 1,000,000." />
    {:else if runProblem}
      <FieldError id="ge-target-err" text={runProblem} />
    {:else}
      <span class="hint" id="ge-target-hint">
        {type === 'total'
          ? HINT_TOTAL
          : type === 'consistency'
            ? HINT_CONSISTENCY
            : type === 'amount'
              ? HINT_AMOUNT
              : HINT_RUN}
      </span>
    {/if}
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
      <div class="field" style="gap: 6px;">
        <span class="field-label" id="ge-type-label">How it counts</span>
        {#if locked}
          <div class="locked-type">
            <Icon name="lock" size={16} stroke={2} />
            <span>
              <b>{typeInfo.title}</b>
              <span class="num">
                {#if type === 'total'}
                  Each tick adds 1
                {:else if type === 'consistency'}
                  Each week a habit hits its target counts 1
                {:else}
                  · {typeInfo.text.charAt(0).toLowerCase()}{typeInfo.text.slice(1, -1)}
                {/if}
              </span>
            </span>
          </div>
          <span class="hint">
            {#if type === 'total' || type === 'consistency'}
              Locked once something has counted. To count another way, start a new goal.
            {:else}
              It can’t change once something has counted.
            {/if}
          </span>
        {:else}
          <div role="radiogroup" aria-labelledby="ge-type-label" class="type-list">
            {#each TYPES as t (t.type)}
              <label>
                <input
                  type="radio"
                  name="ge-type"
                  checked={type === t.type}
                  onchange={() => pickType(t.type)}
                />
                <span class="type-text">
                  <b>{t.title}</b>
                  <span class="what">{t.text}</span>
                  <span class="example">{t.example}</span>
                </span>
              </label>
            {/each}
          </div>
        {/if}
      </div>
      {#if type === 'amount'}
        <div class="field">
          <label for="ge-unit">Unit</label>
          <input
            id="ge-unit"
            type="text"
            autocomplete="off"
            maxlength={MAX_UNIT}
            aria-invalid={unitProblem ? 'true' : undefined}
            aria-describedby={unitProblem ? 'ge-unit-err' : 'ge-unit-hint'}
            bind:value={unit}
            bind:this={unitInput}
            oninput={unitInputChanged}
          />
          {#if unitProblem}
            <FieldError id="ge-unit-err" text="Give the unit, like “minutes”." />
          {:else}
            <span class="hint" id="ge-unit-hint">{HINT_UNIT_AMOUNT}</span>
          {/if}
        </div>
      {/if}
      {@render habitsFeed()}
      {#if type === 'mixed'}{@render weightsList()}{/if}
      <AreaField
        value={areaId}
        onpick={(id) => {
          areaPicked = id;
          areaTouched = true;
        }}
        onnew={newArea}
      />
      {#if type !== 'mixed'}{@render targetField()}{/if}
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
            aria-required={type === 'mixed' ? 'true' : undefined}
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
            <span class="hint" id="ge-end-hint">
              {type === 'mixed'
                ? 'Needed: habits count their due days up to it.'
                : 'Optional. Empty: no end date.'}
            </span>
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
