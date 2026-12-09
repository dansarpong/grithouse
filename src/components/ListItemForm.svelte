<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { ListItem, ListItemStatus } from '../core';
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
  import { deleteFailed, undoDelete } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';

  let {
    itemId,
    leave,
    dirty = $bindable(false),
  }: { itemId: string; leave: () => void; dirty?: boolean } = $props();

  const live = $derived(lists.get(itemId) ?? lists.deletedItem(itemId));
  const deletedElsewhere = $derived(!lists.get(itemId) && !!lists.deletedItem(itemId));
  const first = untrack(() => lists.get(itemId)) as ListItem;
  const thing = first.list === 'reading' ? 'book' : 'idea';
  const THING = thingName(first.list);
  const today = $derived(habits.today);

  let title = $state(first.title);
  let note = $state(first.note ?? '');
  let status = $state<ListItemStatus>(first.status);
  let finishedOn = $state(first.finished_on ?? untrack(() => habits.today));
  let titleInvalid = $state<'empty' | 'long' | null>(null);
  let saving = false;
  let titleField: HTMLInputElement | undefined = $state();

  const titleLength = $derived(codePoints(title));
  const noteLength = $derived(codePoints(note));
  let partialDate = $state(false);
  const dateError = $derived(
    status === 'finished' ? finishedError(finishedOn, today, partialDate) : null,
  );
  const dateInvalid = $derived(!!dateError);
  $effect(() => {
    dirty = title !== first.title || note !== (first.note ?? '');
  });

  function oneLine() {
    if (/[\r\n]/.test(title)) title = title.replace(/\s*[\r\n]+\s*/g, ' ');
    titleInvalid = null;
  }

  function failed(e: unknown) {
    ui.showError(
      'Couldn’t save.',
      failureKind(e) === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
  }

  async function save(e: Event) {
    e.preventDefault();
    if (saving) return;
    if (title.trim() === '' || titleLength > MAX_LIST_TITLE || dateInvalid) {
      titleInvalid = title.trim() === '' ? 'empty' : titleLength > MAX_LIST_TITLE ? 'long' : null;
      await tick();
      (titleInvalid ? titleField : document.getElementById('li-finished'))?.focus();
      return;
    }
    saving = true;
    const before = lists.get(itemId);
    try {
      const saved = await lists.save(itemId, {
        title,
        note,
        status,
        finished_on: status === 'finished' ? finishedOn : null,
      });
      if (!saved) throw new Error('gone');
      if (before && before.status !== saved.status)
        ui.showToast(
          `Moved to ${sectionName(saved.list, saved.status)}`,
          '',
          () => void lists.putBack(before).catch(failed),
        );
      leave();
    } catch (err) {
      failed(err);
    } finally {
      saving = false;
    }
  }

  async function remove() {
    let gone: ListItem | null;
    try {
      gone = await lists.remove(itemId);
    } catch (e) {
      deleteFailed(live?.title ?? `This ${thing}`, e);
      return;
    }
    if (!gone) return;
    ui.showToast(
      `${THING[0]!.toUpperCase()}${THING.slice(1)} deleted`,
      'Find it in Recently deleted',
      undoDelete(gone.title, () => lists.restore(gone.id)),
    );
    leave();
  }

  async function restore() {
    try {
      await lists.restore(itemId);
    } catch (e) {
      failed(e);
    }
  }
</script>

{#if live}
  <form class="editor-form list-fields" novalidate onsubmit={save}>
    {#if deletedElsewhere}
      <div class="banner" role="status">
        <Icon name="alert" />
        <span>This {thing} was deleted on another device.</span>
        <button type="button" onclick={restore}>Restore</button>
      </div>
    {/if}
    <div class="field">
      <label for="li-title">Title</label>
      <input
        id="li-title"
        type="text"
        autocomplete="off"
        aria-invalid={titleInvalid || titleLength > MAX_LIST_TITLE ? 'true' : undefined}
        aria-describedby={titleInvalid || titleLength > MAX_LIST_TITLE ? 'li-title-err' : undefined}
        bind:value={title}
        bind:this={titleField}
        oninput={oneLine}
      />
      {#if titleInvalid === 'empty'}
        <FieldError id="li-title-err" text="Give it a title." />
      {:else if titleLength > MAX_LIST_TITLE}
        <FieldError id="li-title-err" text="Up to 300 characters." />
      {/if}
      {#if titleLength >= TITLE_COUNT_FROM}
        <span class="hint num" style="text-align: right;">{titleLength} / {MAX_LIST_TITLE}</span>
      {/if}
    </div>

    <div class="field">
      <label for="li-note">Note (optional)</label>
      <textarea
        id="li-note"
        class="notes"
        rows="3"
        maxlength={MAX_LIST_NOTE}
        bind:value={note}
        aria-describedby="li-note-hint"></textarea>
      <span class="count-row">
        <span class="hint" id="li-note-hint">Plain text. Line breaks are kept.</span>
        {#if noteLength >= NOTE_COUNT_FROM}
          <span class="hint num">
            {noteLength.toLocaleString('en')} / {MAX_LIST_NOTE.toLocaleString('en')}
          </span>
        {/if}
      </span>
    </div>

    <div class="field" style="gap: 6px;">
      <span class="field-label" id="li-where">Where</span>
      <div role="group" aria-labelledby="li-where" class="segmented stack-narrow">
        {#each STATUSES as s (s)}
          <button type="button" aria-pressed={status === s} onclick={() => (status = s)}>
            {sectionName(first.list, s)}
          </button>
        {/each}
      </div>
    </div>

    {#if status === 'finished'}
      <div class="field">
        <label for="li-finished">Finished on</label>
        <input
          id="li-finished"
          type="date"
          min="2000-01-01"
          max={today}
          aria-invalid={dateInvalid ? 'true' : undefined}
          aria-describedby={dateError ? 'li-finished-err li-finished-hint' : 'li-finished-hint'}
          bind:value={finishedOn}
          oninput={(e) => (partialDate = e.currentTarget.validity.badInput)}
        />
        {#if dateError}<FieldError id="li-finished-err" text={dateError} />{/if}
        <span class="hint" id="li-finished-hint">Today or an earlier day.</span>
      </div>
    {/if}

    <div class="editor-actions list-form-actions">
      <button class="btn btn-primary" type="submit" style="justify-content: center;">
        <span>Save</span>
      </button>
      <button type="button" class="btn btn-secondary" onclick={remove}>
        <Icon name="trash" size={18} /><span>Delete {thing}</span>
      </button>
    </div>
  </form>
{/if}
