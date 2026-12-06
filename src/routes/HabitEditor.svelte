<script lang="ts">
  import { onMount, tick } from 'svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import { scheduleInForce, type IsoWeekday, type ScheduleInput, type ScheduleRule } from '../core';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';

  const ICONS = ['flag', 'book', 'pen', 'target', 'sun', 'moon', 'repeat', 'star'] as const;
  const COLOURS = ['clay', 'indigo', 'plum', 'slate', 'moss', 'teal', 'ochre'] as const;
  const DAYS: { n: IsoWeekday; label: string }[] = [
    { n: 1, label: 'Mon' },
    { n: 2, label: 'Tue' },
    { n: 3, label: 'Wed' },
    { n: 4, label: 'Thu' },
    { n: 5, label: 'Fri' },
    { n: 6, label: 'Sat' },
    { n: 7, label: 'Sun' },
  ];
  const OFTEN: { rule: ScheduleRule; label: string }[] = [
    { rule: 'daily', label: 'Daily' },
    { rule: 'times_per_week', label: 'Times a week' },
    { rule: 'set_days', label: 'Set days' },
  ];

  const editingId = router.habitId;
  const habit = editingId ? habits.habit(editingId) : undefined;
  const inForce = habit ? scheduleInForce(habits.schedulesOf(habit.id), habits.today) : null;

  let name = $state(habit?.name ?? '');
  let icon = $state<string>(habit?.icon ?? 'flag');
  let colour = $state<string>(habit?.color ?? 'clay');
  let rule = $state<ScheduleRule>(inForce?.rule ?? 'daily');
  let count = $state(inForce?.times_per_week ?? 3);
  let days = $state<IsoWeekday[]>(inForce?.days ? [...inForce.days] : [1, 2, 3, 4, 5]);
  let cue = $state(habit?.when_cue ?? '');
  let invalid = $state(false);
  let saving = $state(false);
  let nameInput: HTMLInputElement | undefined = $state();

  // Editing a habit that isn't there (an old link, or another account) goes back to Today.
  onMount(() => {
    if (editingId && !habit) router.go('/');
  });

  function toggleDay(n: IsoWeekday) {
    days = days.includes(n) ? days.filter((d) => d !== n) : [...days, n].sort();
  }

  function pickRule(next: ScheduleRule) {
    rule = next;
    if (next === 'set_days' && days.length === 0) days = [1, 2, 3, 4, 5];
  }

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (saving) return;
    if (!name.trim()) {
      invalid = true;
      await tick();
      nameInput?.focus();
      return;
    }
    saving = true;
    const schedule: ScheduleInput = {
      rule,
      times_per_week: rule === 'times_per_week' ? count : null,
      days: rule === 'set_days' ? days : null,
    };
    const input = {
      name: name.trim(),
      icon,
      color: colour,
      when_cue: cue.trim() || null,
      schedule,
    };
    if (editingId) await habits.update(editingId, input);
    else await habits.create(input);
    router.go('/');
  }

  async function archive() {
    if (!editingId || saving) return;
    saving = true;
    await habits.archive(editingId);
    router.go('/');
  }

  const caption = $derived(
    rule === 'times_per_week'
      ? `${count === 1 ? 'Any day counts.' : `Any ${count} days count.`} Changes apply from today; past weeks keep the schedule they had.`
      : 'Changes apply from today; past weeks keep the schedule they had.',
  );
</script>

{#if !editingId || habit}
  <main class="editor">
    <div class="topbar">
      <div class="topbar-left">
        <a
          class="help"
          href="/"
          aria-label="Back"
          style="margin: 0 0 0 -12px;"
          onclick={(e) => {
            e.preventDefault();
            router.go('/');
          }}
        >
          <Icon name="back" size={24} />
        </a>
        <h1 class="label" tabindex="-1">{editingId ? 'Edit habit' : 'New habit'}</h1>
      </div>
      <div class="topbar-right"><HelpButton /></div>
    </div>
    <form class="editor-form" novalidate onsubmit={save}>
      <div class="field">
        <label for="he-name">Name</label>
        <input
          id="he-name"
          type="text"
          autocomplete="off"
          aria-invalid={invalid ? 'true' : undefined}
          bind:value={name}
          bind:this={nameInput}
          oninput={() => (invalid = false)}
        />
      </div>
      <div class="field">
        <span class="field-label">Icon and colour</span>
        <div role="group" aria-label="Icon" class="swatches icons">
          {#each ICONS as i (i)}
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
          {#each COLOURS as c (c)}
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
          <div role="group" aria-label="Days" class="day-toggles">
            {#each DAYS as d (d.n)}
              <button
                type="button"
                aria-pressed={days.includes(d.n)}
                onclick={() => toggleDay(d.n)}
              >
                {d.label}
              </button>
            {/each}
          </div>
        {/if}
        <span class="hint">{caption}</span>
      </div>
      <div class="field">
        <label for="he-when">When will you do it?</label>
        <input
          id="he-when"
          type="text"
          autocomplete="off"
          placeholder="After I… / At… / When…"
          aria-describedby="he-when-hint"
          bind:value={cue}
        />
        <span class="hint" id="he-when-hint">
          Optional. A clear “when” makes a habit far more likely to happen.
        </span>
      </div>
      <div class="editor-actions">
        <button class="btn btn-primary" type="submit" style="justify-content: center;">
          <span>Save habit</span>
        </button>
        {#if editingId}
          <button class="btn-text" type="button" onclick={archive}>Archive habit</button>
        {/if}
      </div>
    </form>
  </main>
{/if}
