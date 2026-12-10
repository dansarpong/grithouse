<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import HelpButton from '../components/HelpButton.svelte';
  import Icon from '../components/Icon.svelte';
  import JournalEntry from '../components/JournalEntry.svelte';
  import JournalErase from '../components/JournalErase.svelte';
  import JournalFailure from '../components/JournalFailure.svelte';
  import JournalLockLine from '../components/JournalLockLine.svelte';
  import JournalReview from '../components/JournalReview.svelte';
  import JournalSetup from '../components/JournalSetup.svelte';
  import JournalUnlock from '../components/JournalUnlock.svelte';
  import AlertBanner from '../components/AlertBanner.svelte';
  import TitleOnly from '../components/TitleOnly.svelte';
  import { habits } from '../lib/habits.svelte';
  import { journal, type Row } from '../lib/journal.svelte';
  import { groupByMonth, rowDate, rowText, tagCounts } from '../lib/journal-text';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';

  const PAGE = 50;
  const TOP_TAGS = 7;

  $effect(() => {
    if (habits.ready) journal.use();
  });

  const phase = $derived(journal.phase);
  const route = $derived(router.route);
  const entryId = $derived(router.journalId);
  const reviewing = $derived(router.journalReviewing);
  const forgot = $derived(route === '/journal/forgot');
  /** Start again with no entries goes straight on to setting a new passphrase (#130). */
  let settingNew = $state(false);
  const onEntry = $derived(entryId !== null);

  let tag = $state<string | null>(null);
  let limit = $state(PAGE);
  let firstNew = $state<string | null>(null);
  /** The entry made on /journal/new: the address changes under it, the screen stays. */
  let createdId = $state<string | null>(null);
  /** Bumped by New entry on an entry just made: the route is still /journal/new, so the screen is replaced by hand. */
  let blank = $state(0);

  const all = $derived(journal.entries);
  const counts = $derived(tagCounts(all.filter((r) => r.text).map((r) => r.text!.tags)));
  const top = $derived(counts.slice(0, TOP_TAGS));
  const rest = $derived(counts.slice(TOP_TAGS));
  const shownTags = $derived(
    tag && !top.some((t) => t.tag.toLowerCase() === tag!.toLowerCase())
      ? [...top, { tag, n: 0 }]
      : top,
  );
  const filtered = $derived(
    tag ? all.filter((r) => r.text?.tags.some((t) => t.toLowerCase() === tag!.toLowerCase())) : all,
  );
  const visible = $derived(filtered.slice(0, limit));
  const months = $derived(groupByMonth(visible.map((r) => ({ day: r.entry.local_date, r }))));
  const moreCount = $derived(Math.min(PAGE, filtered.length - visible.length));

  const clearTag = () => (tag = null);

  function showMore() {
    const first = visible.length;
    limit += PAGE;
    firstNew = filtered[first]?.entry.id ?? null;
    queueMicrotask(() => document.querySelector<HTMLElement>(`[data-row="${firstNew}"]`)?.focus());
  }

  function pickTag(opener: HTMLElement) {
    ui.picker = {
      title: 'Tags',
      options: [...counts]
        .sort((a, b) => a.tag.localeCompare(b.tag))
        .map((c) => ({ id: c.tag, label: c.tag })),
      value: tag,
      onpick: (id) => (tag = id),
    };
    ui.toggle('picker', opener);
  }

  // The laptop opens the newest entry when none is chosen.
  $effect(() => {
    if (entryId !== 'new') createdId = null;
  });
  const openId = $derived(entryId === 'new' ? createdId : entryId);
  const selectedId = $derived(
    onEntry ? openId : ui.laptop ? (filtered[0]?.entry.id ?? null) : null,
  );

  const subline = (r: Row) => {
    const bits = [...(r.text?.tags ?? [])];
    const mood = journal.moods[r.entry.local_date];
    if (mood !== undefined) bits.push(`Mood ${mood}`);
    return bits.join(' · ');
  };
  const conflicted = (r: Row) => journal.versionsOf(r.entry.id).length > 0;

  function newEntry(e?: MouseEvent) {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0)) return;
    e?.preventDefault();
    if (entryId === 'new' && createdId) {
      createdId = null;
      blank++;
      history.replaceState(null, '', '/journal/new');
      return;
    }
    router.go('/journal/new');
  }
  async function lock() {
    await journal.lock();
  }

  function pick(e: MouseEvent, r: Row) {
    router.click(e, `/journal/${r.entry.id}` as never);
    if (ui.laptop) setTimeout(() => document.querySelector<HTMLElement>('#je-title')?.focus(), 0);
  }

  // N opens a new entry on a laptop when no field has focus.
  onMount(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'n' || e.metaKey || e.ctrlKey || e.altKey || !ui.laptop) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, select, [contenteditable]') || t.closest('.sheet')))
        return;
      if (journal.phase !== 'unlocked' || forgot) return;
      e.preventDefault();
      newEntry();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  let entryRef = $state<{ guard: (to: string) => boolean }>();
  const nextAfterDelete = () => {
    const i = filtered.findIndex((r) => r.entry.id === openId);
    return (filtered[i + 1] ?? filtered[i - 1])?.entry.id ?? null;
  };

  const backLabel = { label: 'Journal', to: '/journal' } as const;
  $effect(() => {
    if (forgot && phase === 'unlocked') router.go('/journal');
  });
  const finishing = $derived(journal.unfinished);
  const progress = $derived(journal.progress);
</script>

{#snippet head()}
  <div class="jhead-actions">
    <button type="button" class="jicon-btn" aria-label="Lock journal" onclick={lock}>
      <Icon name="lock" size={20} stroke={2} />
    </button>
    <a class="jicon-btn phone-only" href="/journal/new" aria-label="New entry" onclick={newEntry}>
      <Icon name="pen" size={20} stroke={2} />
    </a>
    {#if all.length > 0}
      <a class="btn btn-primary btn-inline laptop-only" href="/journal/new" onclick={newEntry}>
        <span>New entry</span><Icon name="pen" stroke={2.5} />
      </a>
    {/if}
  </div>
{/snippet}

{#snippet tagRow()}
  {#if counts.length > 0 || tag}
    <div class="jfilters" role="group" aria-label="Filter by tag">
      <button type="button" aria-pressed={tag === null} onclick={clearTag}>All</button>
      {#each shownTags as t (t.tag)}
        <button
          type="button"
          aria-pressed={tag?.toLowerCase() === t.tag.toLowerCase()}
          onclick={() => (tag = t.tag)}
        >
          {t.tag}
        </button>
      {/each}
      {#if rest.length > 0}
        <button type="button" aria-haspopup="dialog" onclick={(e) => pickTag(e.currentTarget)}>
          More tags · {rest.length}
        </button>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet list()}
  <JournalLockLine />
  {#if finishing}
    <AlertBanner
      icon="key"
      text={`Finishing your passphrase change: ${progress ? progress.done : finishing.done} of ${progress ? progress.total : finishing.total} done.`}
      action="Finish"
      onaction={() => void journal.finish()}
    />
  {/if}
  {#if all.length === 0}
    <div class="empty">
      <h2 class="title2">Nothing written yet.</h2>
      <p class="body">
        Write about today, the week, or nothing in particular. Only you can read it.
      </p>
    </div>
    <a class="btn btn-primary" href="/journal/new" onclick={newEntry}>
      <span>Write the first entry</span><Icon name="pen" stroke={2.5} />
    </a>
  {:else}
    {@render tagRow()}
    {#if filtered.length === 0 && tag}
      <p class="body">No entries tagged “{tag}”.</p>
      <button type="button" class="btn-text" onclick={clearTag}>Show all entries</button>
    {/if}
    {#each months as m (m.heading)}
      <div class="jmonth">
        <div class="section-head"><span class="label">{m.heading}</span></div>
        {#each m.rows as { r } (r.entry.id)}
          {@const t = r.text ? rowText(r.text) : null}
          <a
            class="jrow"
            class:bad={!t}
            href={`/journal/${r.entry.id}`}
            data-row={r.entry.id}
            aria-current={ui.laptop && selectedId === r.entry.id ? 'true' : undefined}
            onclick={(e) => pick(e, r)}
          >
            <span class="num jrow-date">{rowDate(r.entry.local_date)}</span>
            {#if t}
              {#if t.title}<span class="jrow-title" dir="auto">{t.title}</span>{/if}
              {#if t.excerpt}<span class="jrow-excerpt" dir="auto">{t.excerpt}</span>{/if}
            {:else}
              <span class="jrow-title">This entry can’t be read</span>
              <span class="jrow-excerpt">
                It was saved with a different passphrase, or it’s damaged.
              </span>
            {/if}
            {#if conflicted(r)}
              <span class="jrow-flag"><Icon name="repeat" size={14} />Edited on two devices</span>
            {/if}
            {#if subline(r)}<span class="jrow-sub">{subline(r)}</span>{/if}
          </a>
        {/each}
      </div>
    {/each}
    {#if moreCount > 0}
      <button type="button" class="btn btn-secondary" onclick={showMore}>
        <span>Show {moreCount === PAGE ? 50 : moreCount} older</span>
      </button>
    {/if}
  {/if}
{/snippet}

{#snippet pane()}
  {#if reviewing && entryId}
    {#key entryId}<JournalReview id={entryId} />{/key}
  {:else if onEntry}
    {#key `${entryId}:${blank}`}
      <JournalEntry
        bind:this={entryRef}
        id={entryId === 'new' ? null : entryId}
        next={nextAfterDelete}
        oncreated={(id) => (createdId = id)}
      />
    {/key}
  {:else if selectedId}
    {#key selectedId}<JournalEntry
        bind:this={entryRef}
        id={selectedId}
        next={nextAfterDelete}
      />{/key}
  {:else}
    <div class="aside-help"><HelpButton /></div>
  {/if}
{/snippet}

{#if phase === 'loading'}
  <TitleOnly route="/journal" />
{:else if forgot && settingNew && (phase === 'locked' || phase === 'damaged' || phase === 'newer')}
  <AppShell title="Journal" back={backLabel} editor wide nocapture>
    <div class="page-body"><JournalSetup replace /></div>
  </AppShell>
{:else if forgot && (phase === 'locked' || phase === 'damaged' || phase === 'newer')}
  <AppShell title="Journal" back={backLabel} editor wide nocapture>
    <div class="page-body"><JournalErase mode="again" onset={() => (settingNew = true)} /></div>
  </AppShell>
{:else if phase === 'unsupported' || phase === 'newer' || phase === 'damaged'}
  <AppShell title="Journal" wide nocapture>
    <div class="page-body"><JournalFailure kind={phase} again /></div>
  </AppShell>
{:else if phase === 'arriving'}
  <AppShell title="Journal" wide nocapture>
    <div class="page-body jform">
      <div class="jlead">
        {#if status.online}
          <h2 class="title2">Getting your journal from your account…</h2>
          <p class="body">This is the first sync on this device. It takes a moment.</p>
        {:else}
          <h2 class="title2">Your journal will appear when this device is online.</h2>
        {/if}
      </div>
    </div>
  </AppShell>
{:else if phase === 'off'}
  <AppShell title="Journal" back={onEntry || forgot ? backLabel : undefined} wide nocapture>
    <div class="page-body"><JournalSetup /></div>
  </AppShell>
{:else if phase === 'locked'}
  <AppShell title="Journal" back={onEntry ? backLabel : undefined} wide nocapture>
    <div class="page-body"><JournalUnlock entry={onEntry} forgot /></div>
  </AppShell>
{:else if forgot}
  <TitleOnly route="/journal" />
{:else if !ui.laptop && onEntry}
  <AppShell
    title="Journal"
    back={reviewing ? { label: 'Journal', to: `/journal/${entryId}` } : backLabel}
    guard={() => (reviewing || !entryRef ? false : entryRef.guard('/journal'))}
    editor
    wide
    nocapture
  >
    <div class="page-body">{@render pane()}</div>
  </AppShell>
{:else if ui.laptop && (all.length > 0 || onEntry)}
  <AppShell title="Journal" action={head} split aside={pane}>
    <div class="page-body jlist">{@render list()}</div>
  </AppShell>
{:else}
  <AppShell title="Journal" action={head} wide>
    <div class="page-body jlist">{@render list()}</div>
  </AppShell>
{/if}
