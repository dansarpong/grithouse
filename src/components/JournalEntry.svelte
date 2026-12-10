<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { MAX_ENTRY_CHARS, MAX_TAG_CHARS, MAX_TITLE, addTag } from '../core/journal';
  import { PURGE_AFTER_DAYS, daysLeft } from '../core';
  import { isErased } from '../db/journal';
  import CaptureButton from './CaptureButton.svelte';
  import HelpButton from './HelpButton.svelte';
  import { habits } from '../lib/habits.svelte';
  import { failureOf, journal } from '../lib/journal.svelte';
  import { SHOW_COUNT_FROM, entryDate, suggestTags, tagCounts } from '../lib/journal-text';
  import { moreDaysText } from '../lib/deleted-text';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import AlertBanner from './AlertBanner.svelte';
  import FieldError from './FieldError.svelte';
  import Icon from './Icon.svelte';

  /**
   * One entry (P2-JournalEntry, P2-JournalEntryStates, P2-JournalTags): it saves on every pause, so
   * there is no Save button. `id` is null for a new entry, which is stored at its first text.
   */
  let {
    id: given,
    next,
    onback,
    oncreated,
  }: {
    id: string | null;
    /** Where Delete goes: the entry to open next (laptop), or null for the list. */
    next?: () => string | null;
    onback?: (to: string) => void;
    /** A new entry was stored: the screen keeps this component, so the list can select it. */
    oncreated?: (id: string) => void;
  } = $props();

  const initial = untrack(() => (given ? journal.get(given) : undefined));
  let id = $state<string | null>(untrack(() => given));
  let title = $state(initial?.text?.title ?? '');
  let body = $state(initial?.text?.body ?? '');
  let tags = $state<string[]>(initial?.text?.tags ?? []);
  let day = $state<string>(initial?.entry.local_date ?? untrack(() => habits.today));
  let saveState = $state<'' | 'saving' | 'saved' | 'storage' | 'other'>('');
  let dateOpen = $state(false);
  let tagOpen = $state(false);
  let tagText = $state('');
  let tagError = $state('');
  let active = $state(-1);
  let deletedElsewhere = $state(false);

  let dirtyText = false;
  let dirtyDay = false;
  let saving: Promise<void> = Promise.resolve();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let busyTimer: ReturnType<typeof setTimeout> | undefined;
  let bodyEl = $state<HTMLTextAreaElement>();
  let dateEl = $state<HTMLInputElement>();
  let tagEl = $state<HTMLInputElement>();

  const row = $derived(id ? journal.get(id) : undefined);
  const stored = $derived(id ? journal.storedRow(id) : undefined);
  /** Opened by a link: an entry that isn't here, or one that is already deleted. */
  const initialStored = untrack(() => (given ? journal.storedRow(given) : undefined));
  const unknown = untrack(() => !!given && !initial && (!initialStored || isErased(initialStored)));
  const openedDeleted = untrack(
    () => !!given && !!initialStored?.deleted_at && !isErased(initialStored),
  );
  const unreadable = $derived(!!row && row.text === null);
  const versions = $derived(id ? journal.versionsOf(id) : []);

  $effect(() => {
    // Deleted on another device while it is open: the next save brings it back.
    if (id && stored?.deleted_at && !deletedWasMine && !openedDeleted) deletedElsewhere = true;
    else if (!stored?.deleted_at) deletedElsewhere = false;
  });
  let deletedWasMine = false;

  // A pulled change to the text, while nothing here is waiting to save, is shown.
  let lastStamp = untrack(() => initial?.entry.field_hlc.body ?? '');
  /** The stored entry the text on screen was made from: a save names it, so a pull's edit is kept, not replaced. */
  let base = untrack(() => initial?.entry);
  $effect(() => {
    const r = row;
    if (!r?.text || r.entry.field_hlc.body === lastStamp) return;
    lastStamp = r.entry.field_hlc.body ?? '';
    untrack(() => {
      if (dirtyText) return;
      base = r.entry;
      title = r.text!.title;
      body = r.text!.body;
      tags = [...r.text!.tags];
    });
  });
  $effect(() => {
    const r = row;
    if (r && !dirtyDay) untrack(() => (day = r.entry.local_date));
  });

  const hasText = () => title.trim() !== '' || body.trim() !== '';

  function touch(text: boolean) {
    if (text) dirtyText = true;
    else dirtyDay = true;
    clearTimeout(timer);
    timer = setTimeout(() => void flush(), 1000);
  }

  /** Saves what is waiting; resolves once it is stored (or failed). */
  function flush(): Promise<void> {
    clearTimeout(timer);
    saving = saving.then(save);
    return saving;
  }

  async function save() {
    if (!dirtyText && !dirtyDay) return;
    const text = { title, body, tags: [...tags] };
    const date = day;
    const wasText = dirtyText;
    const wasDay = dirtyDay;
    dirtyText = dirtyDay = false;
    if (id === null && !hasText()) return;
    busyTimer = setTimeout(() => (saveState = 'saving'), 300);
    try {
      if (id === null) {
        const made = await journal.create({ ...text, local_date: date });
        id = made.id;
        lastStamp = made.field_hlc.body ?? '';
        base = made;
        history.replaceState(null, '', `/journal/${made.id}`);
        oncreated?.(made.id);
      } else {
        if (deletedElsewhere) {
          deletedWasMine = true;
          await journal.restore(id);
          deletedElsewhere = false;
        }
        const saved = await journal.update(id, {
          ...(wasText ? { text, ...(base ? { base } : {}) } : {}),
          ...(wasDay ? { local_date: date } : {}),
        });
        if (saved) {
          lastStamp = saved.field_hlc.body ?? lastStamp;
          if (wasText) base = saved;
        }
      }
      saveState = 'saved';
    } catch (e) {
      // Kept on screen; it tries again at the next pause.
      dirtyText ||= wasText;
      dirtyDay ||= wasDay;
      saveState = failureOf(e);
    } finally {
      clearTimeout(busyTimer);
    }
  }

  const unlisten = journal.onLock(flush);
  onMount(() => {
    if (!given) bodyEl?.focus();
  });
  onDestroy(() => {
    unlisten();
    clearTimeout(timer);
    if (dirtyText || dirtyDay) void flush();
  });

  /** Leaving waits for the save. */
  export function guard(to: string): boolean {
    if (!dirtyText && !dirtyDay) return false;
    void flush().then(() => (onback ? onback(to) : router.go(to as never)));
    return true;
  }

  const count = $derived([...title].length + [...body].length);
  const full = $derived(count >= MAX_ENTRY_CHARS);

  function onTitleKey(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      bodyEl?.focus();
    }
  }
  function onBodyKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && ui.laptop && id)
      document.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus();
  }

  async function openDate() {
    dateOpen = !dateOpen;
    if (dateOpen) {
      await tick();
      dateEl?.focus();
    }
  }

  // Tags.
  const known = $derived(tagCounts(journal.entries.filter((r) => r.text).map((r) => r.text!.tags)));
  const matches = $derived(suggestTags(known, tagText));
  const typedNew = $derived(
    tagText.trim() !== '' &&
      !known.some((k) => k.tag.toLowerCase() === tagText.trim().toLowerCase()),
  );
  const options = $derived([...matches, ...(typedNew ? [`“${tagText.trim()}” as a new tag`] : [])]);

  function commit(typed: string) {
    const lower = typed.trim().toLowerCase();
    const existing = known.find((k) => k.tag.toLowerCase() === lower)?.tag;
    const result = addTag(tags, existing ?? typed);
    if (!result.ok) {
      tagError =
        result.reason === 'too-long'
          ? 'Tags are up to 30 characters.'
          : 'An entry has up to 10 tags.';
      return;
    }
    tagError = '';
    tagText = '';
    active = -1;
    if (result.added) {
      tags = result.tags;
      touch(true);
    }
  }
  function onTagKey(e: KeyboardEvent) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      const pick = active >= 0 ? options[active] : undefined;
      if (pick && active < matches.length) commit(pick);
      else commit(tagText);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      active = Math.min(options.length - 1, active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      active = Math.max(-1, active - 1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeTag();
    }
  }
  function closeTag() {
    tagOpen = false;
    tagText = '';
    tagError = '';
    active = -1;
  }
  async function openTag() {
    tagOpen = true;
    await tick();
    tagEl?.focus();
  }
  function removeTag(t: string) {
    tags = tags.filter((x) => x !== t);
    tagError = '';
    touch(true);
  }

  // XP.
  const xpLine = $derived(
    !habits.settings.game
      ? ''
      : journal.earned === null
        ? '+5 XP for writing today'
        : journal.earned.id !== null && journal.earned.id === id
          ? '+5 XP earned today'
          : '',
  );

  async function remove() {
    if (!id) return;
    const gone = id;
    const name = title.trim();
    const to = next?.() ?? null;
    deletedWasMine = true;
    clearTimeout(timer);
    dirtyText = dirtyDay = false;
    await saving;
    if (!(await journal.remove(gone))) return;
    ui.showToast(
      name ? `${name} deleted` : 'Entry deleted',
      'Find it in Recently deleted',
      () => void journal.restore(gone),
    );
    router.go(to ? (`/journal/${to}` as never) : '/journal');
  }

  const deletedDays = $derived.by(() => {
    if (!stored?.deleted_at || !id) return PURGE_AFTER_DAYS;
    const seen = habits.deletedSeen[`journal_entry:${id}`] ?? null;
    return seen === null
      ? PURGE_AFTER_DAYS
      : daysLeft(seen, new Date(Date.now() + habits.serverOffset));
  });
</script>

{#if unknown}
  <div class="jform">
    <div class="jlead">
      <h2 class="title2" tabindex="-1">This entry isn’t here.</h2>
      <p class="body">It may have been deleted for good, or it belongs to another account.</p>
    </div>
    <a class="btn btn-primary" href="/journal" onclick={(e) => router.click(e, '/journal')}>
      <span>Go to Journal</span>
    </a>
  </div>
{:else if openedDeleted && stored?.deleted_at}
  <div class="jform">
    <div class="jlead">
      <h2 class="title2" tabindex="-1">This entry was deleted.</h2>
      <p class="body">
        {#if row?.text?.title}“{row.text.title}” is{:else}It is{/if} in Recently deleted {moreDaysText(
          deletedDays,
        )}. Restore it to bring it back.
      </p>
    </div>
    <a
      class="btn btn-primary"
      href="/settings/deleted"
      onclick={(e) => router.click(e, '/settings/deleted')}
    >
      <span>Open Recently deleted</span>
    </a>
  </div>
{:else if unreadable}
  <div class="jentry">
    <div class="jlead">
      <h2 class="title2" tabindex="-1">This entry can’t be read</h2>
      <p class="body">It was saved with a different passphrase, or it’s damaged.</p>
    </div>
    <div class="jactions">
      <button type="button" class="btn-text" onclick={remove}>Delete</button>
    </div>
  </div>
{:else}
  <div class="jentry">
    {#if deletedElsewhere}
      <AlertBanner
        icon="alert"
        text="This entry was deleted on another device. Writing brings it back."
      />
    {/if}
    {#if versions.length > 0}
      <AlertBanner
        icon="repeat"
        text="Edited on two devices. Both versions are kept."
        action="Review"
        role="status"
        onaction={() => void flush().then(() => router.go(`/journal/${id}/review` as never))}
      />
    {/if}
    <div class="jmeta">
      <button
        type="button"
        class="jdate"
        aria-label={`Date: ${entryDate(day)}. Change`}
        aria-expanded={dateOpen}
        onclick={openDate}
      >
        <span>{entryDate(day)}</span><Icon name="chevron-down" size={14} />
      </button>
      <span class="jmeta-right">
        <span class="jstatus" role="status">
          {#if saveState === 'saving'}Saving…{:else if saveState === 'saved'}<Icon
              name="lock"
              size={12}
            />Saved, encrypted{:else if saveState === 'storage'}<Icon name="alert" size={12} />Not
            saved: this device is out of storage. It tries again at your next pause.{:else if saveState === 'other'}<Icon
              name="alert"
              size={12}
            />Not saved. It tries again at your next pause.{/if}
        </span>
        <span class="laptop-only aside-actions"><CaptureButton /><HelpButton /></span>
      </span>
    </div>
    {#if dateOpen}
      <div class="field">
        <label for="je-date">Date</label>
        <input
          id="je-date"
          bind:this={dateEl}
          type="date"
          value={day}
          min="2000-01-01"
          max={habits.today}
          onchange={(e) => {
            const v = e.currentTarget.value;
            if (v && v >= '2000-01-01' && v <= habits.today) {
              day = v;
              touch(false);
            }
          }}
        />
      </div>
    {/if}
    <textarea
      id="je-title"
      class="jtitle"
      rows="1"
      dir="auto"
      placeholder="Title"
      aria-label="Title"
      maxlength={MAX_TITLE}
      bind:value={title}
      oninput={() => {
        if (count > MAX_ENTRY_CHARS)
          title = [...title].slice(0, Math.max(0, MAX_ENTRY_CHARS - [...body].length)).join('');
        touch(true);
      }}
      onkeydown={onTitleKey}
      onblur={() => void flush()}></textarea>
    <textarea
      id="je-body"
      class="jbody"
      dir="auto"
      placeholder="Write here"
      aria-label="Body"
      bind:this={bodyEl}
      bind:value={body}
      oninput={() => {
        if (count > MAX_ENTRY_CHARS)
          body = [...body].slice(0, Math.max(0, MAX_ENTRY_CHARS - [...title].length)).join('');
        touch(true);
      }}
      onkeydown={onBodyKey}
      onblur={() => void flush()}></textarea>
    {#if full}
      <p class="hint">This entry is full. Start a new one to keep writing.</p>
    {:else if count >= SHOW_COUNT_FROM}
      <p class="hint">
        <span class="num">
          {count.toLocaleString('en-GB')} / {MAX_ENTRY_CHARS.toLocaleString('en-GB')}
        </span> characters
      </p>
    {/if}
    <div class="jtags">
      <div class="jchips">
        {#each tags as t (t)}
          <span class="jchip">
            <span dir="auto">{t}</span>
            <button type="button" aria-label={`Remove tag ${t}`} onclick={() => removeTag(t)}>
              <Icon name="close" size={12} stroke={2.5} />
            </button>
          </span>
        {/each}
        {#if !tagOpen}
          <button type="button" class="jchip jadd" onclick={openTag}>+ Tag</button>
        {/if}
      </div>
      {#if tagOpen}
        <div class="field jtagfield">
          <label for="je-tag">Tag</label>
          <input
            id="je-tag"
            bind:this={tagEl}
            bind:value={tagText}
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls="je-tag-list"
            aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `je-tag-o${active}` : undefined}
            aria-invalid={tagError ? 'true' : undefined}
            aria-describedby={tagError ? 'je-tag-err' : undefined}
            autocomplete="off"
            maxlength={MAX_TAG_CHARS + 20}
            oninput={() => {
              tagError =
                [...tagText.trim()].length > MAX_TAG_CHARS ? 'Tags are up to 30 characters.' : '';
              active = -1;
            }}
            onkeydown={onTagKey}
            onblur={() => {
              if (tagText.trim() === '') closeTag();
            }}
          />
          {#if tagError}<FieldError id="je-tag-err" text={tagError} />{/if}
          {#if options.length > 0}
            <div class="jsuggest" role="listbox" id="je-tag-list" aria-label="Tags">
              {#each options as o, i (o)}
                <div
                  role="option"
                  id={`je-tag-o${i}`}
                  aria-selected={active === i}
                  tabindex="-1"
                  onmousedown={(e) => {
                    e.preventDefault();
                    commit(i < matches.length ? o : tagText);
                  }}
                >
                  {o}
                </div>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
    </div>
    <div class="jactions">
      {#if xpLine}<span class="hint num">{xpLine}</span>{/if}
      {#if id}<button type="button" class="btn-text" onclick={remove}>Delete</button>{/if}
    </div>
  </div>
{/if}
