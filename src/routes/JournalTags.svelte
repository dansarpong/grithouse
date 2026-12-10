<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AlertBanner from '../components/AlertBanner.svelte';
  import AppShell from '../components/AppShell.svelte';
  import FieldError from '../components/FieldError.svelte';
  import GoalBar from '../components/GoalBar.svelte';
  import Icon from '../components/Icon.svelte';
  import JournalUnlock from '../components/JournalUnlock.svelte';
  import Sheet from '../components/Sheet.svelte';
  import TitleOnly from '../components/TitleOnly.svelte';
  import { checkRename } from '../core/journal-tags';
  import { habits } from '../lib/habits.svelte';
  import { journal } from '../lib/journal.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  $effect(() => {
    if (habits.ready) journal.use();
  });
  const phase = $derived(journal.phase);
  const back = { label: 'Appearance and names', to: '/appearance' } as const;
  const tags = $derived(journal.tagCounts ?? []);
  const progress = $derived(journal.tagProgress);
  const unfinished = $derived(journal.tagUnfinished);
  const entries = (n: number) => (n === 1 ? '1 entry' : `${n} entries`);

  $effect(() => {
    if (phase === 'off') router.go('/journal');
  });

  let renaming = $state<{ tag: string; n: number } | null>(null);
  let typed = $state('');
  let input = $state<HTMLInputElement>();
  $effect(() => {
    if (ui.panel !== 'tag-rename') renaming = null;
  });
  const check = $derived(renaming ? checkRename(typed, renaming.tag) : null);
  let asked = $state(false);
  const error = $derived(
    check && !check.ok && check.reason === 'too-long'
      ? 'Tags are up to 30 characters.'
      : asked && check && !check.ok && check.reason === 'empty'
        ? 'Type a new name.'
        : '',
  );

  function openRename(tag: string, n: number, opener: HTMLElement) {
    typed = tag;
    asked = false;
    renaming = { tag, n };
    ui.toggle('tag-rename', opener);
    void tick().then(() => input?.select());
  }

  async function rename(e: SubmitEvent) {
    e.preventDefault();
    if (!renaming || !check || progress) return;
    if (!check.ok) {
      if (check.reason === 'unchanged') {
        ui.close();
        settle();
      } else asked = true;
      return;
    }
    const { tag } = renaming;
    try {
      await journal.renameTag(tag, check.tag);
    } catch {
      /* the banner below offers Finish */
    }
    ui.close();
    settle();
  }

  function remove(tag: string, n: number, opener: HTMLElement) {
    ui.confirm = {
      title: `Remove ${tag} from ${entries(n)}?`,
      text: 'The entries stay.',
      primary: {
        label: 'Remove tag',
        run: async () => {
          let ids: string[];
          try {
            ids = await journal.removeTag(tag);
          } catch {
            settle();
            return;
          }
          ui.showToast(`Removed “${tag}” from ${entries(ids.length)}`, '', () => {
            void journal
              .restoreTag(tag, ids)
              .catch(() =>
                ui.showError(
                  `Couldn’t put “${tag}” back`,
                  'Finish it from the banner on this page.',
                ),
              );
          });
          settle();
        },
      },
      secondary: { label: 'Cancel' },
    };
    ui.toggle('confirm', opener);
  }

  // The row that opened a sheet may be gone: focus goes to the title.
  async function settle() {
    await tick();
    if (!document.activeElement || document.activeElement === document.body)
      document.querySelector<HTMLElement>('h1')?.focus();
  }

  onMount(() => () => {
    if (ui.panel === 'tag-rename') ui.close();
  });
</script>

{#if phase === 'loading' || phase === 'arriving' || phase === 'off'}
  <TitleOnly route="/appearance/journal-tags" />
{:else if phase === 'locked'}
  <AppShell title="Journal tags" {back} editor wide nocapture>
    <div class="page-body"><JournalUnlock forgot={false} /></div>
  </AppShell>
{:else if phase !== 'unlocked'}
  <AppShell title="Journal tags" {back} editor wide nocapture>
    <div class="page-body"></div>
  </AppShell>
{:else}
  <AppShell title="Journal tags" {back} sub wide>
    <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
      <p class="body" style="margin: 0;">
        The tags your entries use, A to Z. Add a tag in an entry.
      </p>
      {#if tags.length === 0 && !progress}
        <p class="body" style="margin: 0;">No entry has a tag yet.</p>
      {/if}
      {#if unfinished && !progress}
        <AlertBanner
          icon="key"
          text={`Your tag change didn’t finish: ${unfinished.done} of ${unfinished.total} entries updated.`}
          action="Finish"
          onaction={() => void journal.finishTags().catch(() => {})}
        />
      {/if}
      {#if progress && !renaming}
        <div class="tag-work" role="status">
          <span class="body">Updating {entries(progress.total)}…</span>
          <GoalBar pct={progress.total ? (progress.done / progress.total) * 100 : 0} tall={4} />
        </div>
      {/if}
      <div class="tag-box">
        {#each tags as t (t.tag)}
          <div class="tag-row">
            <span class="tag-name">{t.tag}</span>
            <span class="tag-count num">{entries(t.n)}</span>
            <button
              type="button"
              class="btn-text"
              disabled={!!progress}
              aria-label={`Rename ${t.tag}`}
              onclick={(e) => openRename(t.tag, t.n, e.currentTarget)}
            >
              Rename
            </button>
            <button
              type="button"
              class="tag-trash"
              disabled={!!progress}
              aria-label={`Remove ${t.tag} from every entry`}
              onclick={(e) => remove(t.tag, t.n, e.currentTarget)}
            >
              <Icon name="trash" size={18} />
            </button>
          </div>
        {/each}
      </div>
    </div>
  </AppShell>
{/if}

{#if renaming && ui.panel === 'tag-rename'}
  <Sheet title="Rename tag" modal>
    <form class="jform" onsubmit={rename} novalidate>
      <div class="field">
        <label for="tag-rename">Rename “{renaming.tag}”</label>
        <input
          id="tag-rename"
          bind:this={input}
          bind:value={typed}
          oninput={() => (asked = false)}
          autocomplete="off"
          readonly={!!progress}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'tag-rename-err' : 'tag-rename-hint'}
        />
        {#if error}
          <FieldError id="tag-rename-err" text={error} />
        {:else}
          <span id="tag-rename-hint" class="hint">Updates {entries(renaming.n)}.</span>
        {/if}
      </div>
      {#if progress}
        <div class="tag-work" role="status">
          <span class="body">Updating {entries(progress.total)}…</span>
          <GoalBar pct={progress.total ? (progress.done / progress.total) * 100 : 0} tall={4} />
        </div>
      {/if}
      <button
        class="btn btn-primary btn-center"
        type="submit"
        aria-disabled={!!progress}
        aria-busy={!!progress}
      >
        <span>Rename</span>
      </button>
    </form>
  </Sheet>
{/if}
