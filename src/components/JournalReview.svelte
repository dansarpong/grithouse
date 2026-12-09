<script lang="ts">
  import { journal, type Row } from '../lib/journal.svelte';
  import { versionTime } from '../lib/journal-text';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  /** Edited on two devices: the versions side by side and the three outcomes (P2-JournalConflict, P2-JournalConflictStates). */
  let { id }: { id: string } = $props();

  const current = $derived(journal.get(id));
  const others = $derived(journal.versionsOf(id));
  let open = $state<Record<string, boolean>>({});
  let busy = $state(false);
  let resolved = false;

  const preview = (r: Row) => {
    const t = r.text;
    if (!t) return '';
    return [t.title.trim(), t.body].filter(Boolean).join('\n');
  };
  const head = (text: string) => text.split('\n').slice(0, 6).join('\n');
  const long = (text: string) => text.split('\n').length > 6;

  $effect(() => {
    if (current && others.length === 0 && !resolved) router.go(`/journal/${id}` as never);
  });

  async function run(toast: [string, string], act: () => Promise<() => Promise<void>>) {
    if (busy) return;
    busy = true;
    resolved = true;
    try {
      const undo = await act();
      ui.showToast(toast[0], toast[1], () => void undo());
      router.go(`/journal/${id}` as never);
    } catch {
      resolved = false;
      ui.showError('That didn’t work', 'Try again.');
    } finally {
      busy = false;
    }
  }

  function keepCurrent() {
    const all = others.map((o) => o.entry.id);
    void run(
      all.length > 1
        ? [`Deleted ${all.length} other versions`, '']
        : ['Kept the current version', 'The other one is deleted'],
      () => journal.resolveKeepCurrent(all),
    );
  }
  function useOther(o: Row) {
    if (!o.text || !current) return;
    const replaced = current.text ?? { title: '', body: '', tags: [] };
    void run(['Using the other version', 'The one it replaced is deleted'], () =>
      journal.resolveUseOther(id, o, replaced),
    );
  }
  function keepBoth(o: Row) {
    if (!o.text) return;
    void run(['Kept both', 'The other is now its own entry'], () => journal.resolveKeepBoth(o));
  }
  const multi = $derived(others.length > 1);
</script>

{#snippet card(r: Row, label: string, isCurrent: boolean)}
  {@const text = preview(r)}
  <section class="jcard" class:current={isCurrent} aria-label={label}>
    <div class="jcard-head">
      <span class="label" class:muted={!isCurrent}>{label}</span>
      <span class="num jcard-time">
        {versionTime(r.entry.field_hlc.body ?? r.entry.updated_hlc)}
      </span>
    </div>
    {#if r.text === null}
      <p class="body">This version can’t be read: it was saved with a different passphrase.</p>
    {:else}
      <p class="jcard-text" dir="auto">{open[r.entry.id] ? text : head(text)}</p>
      {#if long(text)}
        <button
          type="button"
          class="btn-text"
          aria-expanded={!!open[r.entry.id]}
          onclick={() => (open[r.entry.id] = !open[r.entry.id])}
        >
          {open[r.entry.id] ? 'Show less' : 'Show all'}
        </button>
      {/if}
    {/if}
    {#if !isCurrent && multi}
      <div class="jcard-actions">
        <button
          type="button"
          class="btn-text"
          disabled={!r.text || busy}
          onclick={() => useOther(r)}
        >
          Use this version
        </button>
        <button
          type="button"
          class="btn-text"
          disabled={!r.text || busy}
          onclick={() => keepBoth(r)}
        >
          Keep as its own entry
        </button>
      </div>
    {/if}
  </section>
{/snippet}

{#if current}
  <div class="jreview">
    <div class="jcards">
      {@render card(current, 'Current · this device', true)}
      {#each others as o (o.entry.id)}
        {@render card(o, 'Other version · another device', false)}
      {/each}
    </div>
    <div class="jreview-actions">
      <button class="btn btn-primary" type="button" aria-busy={busy} onclick={keepCurrent}>
        <span>Keep current</span>
      </button>
      {#if !multi && others[0]}
        <button
          class="btn btn-secondary"
          type="button"
          disabled={!others[0].text || busy}
          onclick={() => useOther(others[0]!)}
        >
          <span>Use the other version</span>
        </button>
        <button
          class="btn-text"
          type="button"
          disabled={!others[0].text || busy}
          onclick={() => keepBoth(others[0]!)}
        >
          Keep both as separate entries
        </button>
      {/if}
    </div>
  </div>
{/if}
