<script lang="ts">
  import { onMount } from 'svelte';
  import { activeProjects, addDays, MAX_TASK_TITLE } from '../core';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let text = $state('');
  let day = $state<'today' | 'tomorrow' | null>(null);
  let high = $state(false);
  let project = $state<string | null>(ui.captureProject);
  let picking = $state(false);
  let failed = $state<'full' | 'other' | null>(null);
  let busy = false;
  let dialog: HTMLElement | undefined = $state();
  let field: HTMLTextAreaElement | undefined = $state();

  const projects = $derived(activeProjects(habits.projects));
  const chosen = $derived(projects.find((p) => p.id === project));
  const empty = $derived(text.trim() === '');
  const length = $derived([...text].length);
  const target = $derived(ui.laptop ? ui.captureFrom : null);

  onMount(() => field?.focus());

  const pick = (d: 'today' | 'tomorrow') => (day = day === d ? null : d);

  // A title is one line: pasted line breaks become spaces.
  function onInput() {
    if (/[\r\n]/.test(text)) text = text.replace(/\s*[\r\n]+\s*/g, ' ');
    failed = null;
  }

  async function add() {
    if (busy || empty) return;
    busy = true;
    failed = null;
    try {
      const task = await habits.capture({
        title: text,
        due_on:
          day === 'today' ? habits.today : day === 'tomorrow' ? addDays(habits.today, 1) : null,
        priority: high ? 'high' : 'normal',
        project_id: chosen?.id ?? null,
      });
      ui.closeCapture();
      ui.showToast(
        chosen ? `Added to ${chosen.name}` : 'Added to Inbox',
        task.title,
        () => void habits.undoCapture(task.id),
      );
    } catch (e) {
      failed = failureKind(e);
    } finally {
      busy = false;
    }
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (picking) picking = false;
      else ui.closeCapture();
      return;
    }
    if (e.key !== 'Tab' || !dialog) return;
    const items = [
      ...dialog.querySelectorAll<HTMLElement>('button:not([hidden]), textarea, input'),
    ].filter((el) => el.offsetParent !== null);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function onFieldKey(e: KeyboardEvent) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.shiftKey) void add();
  }

  // Laptop: the dropdown sits under the + and a click outside closes it.
  const place = $derived.by(() => {
    if (!target) return '';
    const r = target.getBoundingClientRect();
    return `top: ${r.bottom + 8}px; right: ${Math.max(16, innerWidth - r.right)}px;`;
  });
</script>

<svelte:window {onkeydown} />
<div
  class="scrim modal capture-scrim"
  class:laptop={ui.laptop}
  role="presentation"
  onclick={() => ui.closeCapture()}
></div>
<div
  class="capture"
  class:dropdown={ui.laptop}
  style={place}
  role="dialog"
  aria-modal="true"
  aria-label="Capture"
  bind:this={dialog}
>
  <div class="capture-head">
    <span class="label">Capture</span>
    <button class="close" type="button" aria-label="Close" onclick={() => ui.closeCapture()}>
      <Icon name="close" size={20} />
    </button>
  </div>
  {#if picking}
    <div class="capture-picker">
      <div class="section-head"><span class="label">Add to a project</span></div>
      <label class="radio-row">
        <input
          type="radio"
          name="capture-project"
          checked={project === null}
          onchange={() => {
            project = null;
            picking = false;
          }}
        />
        <span>No project · Inbox</span>
      </label>
      {#each projects as p (p.id)}
        <label class="radio-row">
          <input
            type="radio"
            name="capture-project"
            checked={project === p.id}
            onchange={() => {
              project = p.id;
              picking = false;
            }}
          />
          <span>{p.name}</span>
        </label>
      {/each}
    </div>
  {:else}
    <label for="capture-text" class="sr-only">Task</label>
    <textarea
      id="capture-text"
      rows="1"
      maxlength={MAX_TASK_TITLE}
      placeholder="What needs doing?"
      bind:value={text}
      bind:this={field}
      oninput={onInput}
      onkeydown={onFieldKey}></textarea>
    {#if length >= 450}<span class="capture-count num">{length} / {MAX_TASK_TITLE}</span>{/if}
    <div class="capture-chips">
      <button type="button" aria-pressed={day === 'today'} onclick={() => pick('today')}>
        Today
      </button>
      <button type="button" aria-pressed={day === 'tomorrow'} onclick={() => pick('tomorrow')}>
        Tomorrow
      </button>
      <button type="button" aria-pressed={high} onclick={() => (high = !high)}>
        High priority
      </button>
      {#if projects.length > 0}
        <button
          type="button"
          aria-pressed={!!chosen}
          aria-haspopup="true"
          onclick={() => (picking = true)}
        >
          <Icon name="tasks" size={14} stroke={2} />{chosen ? chosen.name : 'Project'}
        </button>
      {/if}
    </div>
    {#if failed}
      <div class="banner plain fail-banner" role="alert">
        <Icon name="alert" />
        <span>
          {#if failed === 'full'}
            This task wasn’t saved: this device is out of storage. Free up some space, then tap Add
            again.
          {:else}
            This task couldn’t be saved on this device. Tap Add to try again.
          {/if}
        </span>
      </div>
    {/if}
    <button
      type="button"
      class="btn btn-primary btn-center capture-add"
      aria-disabled={empty}
      onclick={add}
    >
      <Icon name="inbox" size={18} /><span>
        {chosen ? `Add to ${chosen.name}` : 'Add to Inbox'}
      </span>
    </button>
  {/if}
</div>
