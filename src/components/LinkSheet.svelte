<script lang="ts">
  import { checklistSub } from '../lib/goal-text';
  import { scheduleText } from '../lib/habit-text';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import AlertBanner from './AlertBanner.svelte';
  import Icon from './Icon.svelte';
  import Sheet from './Sheet.svelte';

  const CAPTION =
    'Counts from today. Ticks from earlier days don’t count towards a newly linked goal.';

  const habit = $derived(ui.linkHabit ? habits.habit(ui.linkHabit) : undefined);
  const goal = $derived(ui.linkGoal ? habits.goal(ui.linkGoal) : undefined);
  const noun = $derived(goal ? 'habit' : 'goal');
  const goals = $derived(habits.activeGoals);
  const choices = $derived(habits.habits.filter((h) => !h.archived));

  let picked = $state<string[]>(
    ui.linkGoal ? habits.habitsOfGoal(ui.linkGoal).map((h) => h.id) : [],
  );
  let saving = $state(false);
  let empty = $state(false);
  let failure = $state<'full' | 'other' | null>(null);

  const total = $derived(picked.length);
  const label = $derived(
    total === 0 ? `Link ${noun}s` : `Link ${total} ${total === 1 ? noun : `${noun}s`}`,
  );
  const plural = $derived(total > 1);
  const failText = $derived(
    failure === 'full'
      ? `${plural ? 'These links weren’t' : 'This link wasn’t'} saved: this device is out of storage. Free up some space, then try again.`
      : `${plural ? 'These links' : 'This link'} couldn’t be saved on this device. Tap ${label} to try again.`,
  );

  async function link() {
    if (saving) return;
    if (picked.length === 0) {
      empty = true;
      return;
    }
    saving = true;
    failure = null;
    try {
      if (goal) await habits.setGoalHabits(goal.id, picked);
      else if (habit) {
        const current = habits.goalsOfHabit(habit.id).map((g) => g.goal.id);
        await habits.setHabitGoals(habit.id, [...new Set([...current, ...picked])]);
      }
      ui.close();
    } catch (e) {
      failure = failureKind(e);
    } finally {
      saving = false;
    }
  }

  function newGoal() {
    ui.newGoalFor = habit?.id ?? null;
    ui.panel = null;
    ui.linkHabit = null;
    router.go('/goals/new');
  }
</script>

{#if habit || goal}
  <Sheet title={goal ? `Link habits to “${goal.name}”` : `Link “${habit!.name}”`} modal>
    {#if habit && goals.length === 0}
      <div class="empty-note">
        <span class="empty-note-title">No goals yet.</span>
        <span class="empty-note-line">
          Make one and this habit will count towards it from today.
        </span>
      </div>
      <button class="btn btn-primary" type="button" onclick={newGoal}>
        <span>New goal</span><Icon name="plus" stroke={2.5} />
      </button>
      <div class="sheet-links end">
        <button class="btn-text" type="button" onclick={() => ui.close()}>Not now</button>
      </div>
    {:else}
      <p class="body" style="font-size: 0.875rem;">
        {goal
          ? 'Pick the habits that should move this goal. Each tick will show its effect.'
          : 'Pick the goals this habit should move. Each tick will show its effect.'}
      </p>
      <div
        role="group"
        aria-label={goal ? 'Habits' : 'Goals'}
        aria-describedby={empty ? 'link-err' : undefined}
        class="checklist"
      >
        {#if goal}
          {#each choices as h (h.id)}
            <label class="check-row tall">
              <input
                type="checkbox"
                bind:group={picked}
                value={h.id}
                onchange={() => (empty = false)}
              />
              <span class="check-text">
                <span class="check-name">{h.name}</span>
                <span class="check-sub num">
                  {scheduleText(habits.schedulesOf(h.id), habits.today)}
                </span>
              </span>
            </label>
          {/each}
        {:else}
          {#each goals as g (g.id)}
            <label class="check-row tall">
              <input
                type="checkbox"
                bind:group={picked}
                value={g.id}
                onchange={() => (empty = false)}
              />
              <span class="check-text">
                <span class="check-name">{g.name}</span>
                <span class="check-sub num">{checklistSub(g, habits.progressOf(g).count)}</span>
              </span>
            </label>
          {/each}
        {/if}
      </div>
      {#if empty}
        <span id="link-err" class="field-error">
          <Icon name="alert" size={16} stroke={2} />
          Pick a {noun} to link, or tap Not now.
        </span>
      {/if}
      <span class="tip">{CAPTION}</span>
      {#if failure}<AlertBanner icon="alert" text={failText} />{/if}
      <button class="btn btn-primary" type="button" onclick={link}>
        <span>{label}</span><Icon name="link" stroke={2.5} />
      </button>
      <div class="sheet-links">
        {#if habit}
          <button class="btn-text" type="button" onclick={newGoal}>+ New goal</button>
        {:else}
          <span></span>
        {/if}
        <button class="btn-text" type="button" onclick={() => ui.close()}>Not now</button>
      </div>
    {/if}
  </Sheet>
{/if}
