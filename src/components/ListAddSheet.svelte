<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import type { ListItemStatus } from '../core';
  import {
    MAX_LIST_NOTE,
    MAX_LIST_TITLE,
    NOTE_COUNT_FROM,
    STATUSES,
    TITLE_COUNT_FROM,
    codePoints,
    finishedError,
    sectionName,
    thingName,
  } from '../core/lists';
  import { failureKind, habits } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { listRoute } from '../lib/list-route';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Sheet from './Sheet.svelte';

  const list = $derived(listRoute().kind);
  const thing = $derived(thingName(list));

  const draft = untrack(() => {
    const d = lists.draft;
    lists.draft = null;
    return d;
  });
  let title = $state(draft?.title ?? '');
  let note = $state(draft?.note ?? '');
  let where = $state<ListItemStatus>(draft?.where ?? 'next');
  let finishedOn = $state(draft?.finishedOn ?? untrack(() => habits.today));
  let partialDate = $state(false);
  let invalid = $state<'empty' | null>(null);
  let added = $state('');
  let busy = false;
  let titleField: HTMLInputElement | undefined = $state();

  const length = $derived(codePoints(title));
  const noteLength = $derived(codePoints(note));
  const tooLong = $derived(length > MAX_LIST_TITLE);

  onMount(() => void tick().then(() => titleField?.focus()));

  const dateError = $derived(
    where === 'finished' ? finishedError(finishedOn, habits.today, partialDate) : null,
  );

  function guard(): boolean {
    if (title === '' && note === '') return false;
    lists.draft = { title, note, where, finishedOn };
    return askToLeave(
      true,
      () => (lists.draft = null),
      ui.opener,
      `This ${thing} won’t be added.`,
      () => (ui.panel = 'list-add'),
    );
  }

  function failed(e: unknown) {
    ui.showError(
      'Couldn’t save.',
      failureKind(e) === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
  }

  /** Adds the item. `again` keeps the sheet open and empties the fields. */
  async function add(again: boolean) {
    if (busy) return;
    if (dateError) {
      document.getElementById('la-finished')?.focus();
      return;
    }
    if (title.trim() === '' || tooLong) {
      invalid = title.trim() === '' ? 'empty' : null;
      titleField?.focus();
      return;
    }
    busy = true;
    try {
      const made = await lists.add(list, {
        title,
        note,
        status: where,
        finished_on: where === 'finished' ? finishedOn : null,
      });
      if (again) {
        added = `Added ${made.title}.`;
        title = '';
        note = '';
        invalid = null;
        titleField?.focus();
      } else ui.close();
    } catch (e) {
      failed(e);
    } finally {
      busy = false;
    }
  }

  function oneLine() {
    if (/[\r\n]/.test(title)) title = title.replace(/\s*[\r\n]+\s*/g, ' ');
    invalid = null;
    added = '';
  }
</script>

<Sheet title={`Add ${thing}`} {guard}>
  <form
    class="editor-form list-fields"
    novalidate
    onsubmit={(e) => {
      e.preventDefault();
      void add(false);
    }}
  >
    <div class="field">
      <label for="la-title">Title</label>
      <input
        id="la-title"
        type="text"
        autocomplete="off"
        aria-invalid={invalid || tooLong ? 'true' : undefined}
        aria-describedby={invalid || tooLong ? 'la-title-err' : undefined}
        bind:value={title}
        bind:this={titleField}
        oninput={oneLine}
        onkeydown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          void add(true);
        }}
      />
      {#if invalid === 'empty'}
        <FieldError id="la-title-err" text="Give it a title." />
      {:else if tooLong}
        <FieldError id="la-title-err" text="Up to 300 characters." />
      {/if}
      {#if length >= TITLE_COUNT_FROM}
        <span class="hint num" style="text-align: right;">{length} / {MAX_LIST_TITLE}</span>
      {/if}
    </div>
    <div class="field">
      <label for="la-note">Note (optional)</label>
      <textarea id="la-note" class="notes" rows="3" maxlength={MAX_LIST_NOTE} bind:value={note}
      ></textarea>
      {#if noteLength >= NOTE_COUNT_FROM}
        <span class="hint num" style="text-align: right;">
          {noteLength.toLocaleString('en')} / {MAX_LIST_NOTE.toLocaleString('en')}
        </span>
      {/if}
    </div>
    <div class="field" style="gap: 6px;">
      <span class="field-label" id="la-where">Where</span>
      <div role="group" aria-labelledby="la-where" class="segmented stack-narrow">
        {#each STATUSES as s (s)}
          <button type="button" aria-pressed={where === s} onclick={() => (where = s)}>
            {sectionName(list, s)}
          </button>
        {/each}
      </div>
    </div>
    {#if where === 'finished'}
      <div class="field">
        <label for="la-finished">Finished on</label>
        <input
          id="la-finished"
          type="date"
          min="2000-01-01"
          max={habits.today}
          aria-invalid={dateError ? 'true' : undefined}
          aria-describedby={dateError ? 'la-finished-err la-finished-hint' : 'la-finished-hint'}
          bind:value={finishedOn}
          oninput={(e) => (partialDate = e.currentTarget.validity.badInput)}
        />
        {#if dateError}<FieldError id="la-finished-err" text={dateError} />{/if}
        <span class="hint" id="la-finished-hint">Today or an earlier day.</span>
      </div>
    {/if}
    <span class="hint tip">Enter in Title adds it and keeps this open for the next one.</span>
    <div role="status" class="hint">{added}</div>
    <button class="btn btn-primary btn-center" type="submit">
      <span>Add {thing}</span>
    </button>
  </form>
</Sheet>
