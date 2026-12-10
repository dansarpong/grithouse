<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import NameField from '../components/NameField.svelte';
  import { lengthError, storedName } from '../core/names';
  import {
    DEFAULT_TAB_NAMES,
    PREF_KEYS,
    TAB_IDS,
    TAB_NAME_MAX,
    tabName,
    type TabId,
  } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router } from '../lib/router.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  type Names = Partial<Record<TabId, string>>;
  const asText = () =>
    Object.fromEntries(TAB_IDS.map((id) => [id, tabName(habits.prefs, id)])) as Record<
      TabId,
      string
    >;
  let text = $state<Record<TabId, string>>(asText());
  const errors = $derived(
    Object.fromEntries(TAB_IDS.map((id) => [id, lengthError(text[id], TAB_NAME_MAX) ?? ''])),
  );
  const stored = (t: Record<TabId, string>): Names => {
    const out: Names = {};
    for (const id of TAB_IDS) {
      const n = storedName(t[id], DEFAULT_TAB_NAMES[id]);
      if (n) out[id] = n;
    }
    return out;
  };
  const dirty = $derived(
    TAB_IDS.some((id) => (stored(text)[id] ?? null) !== (habits.prefs.tabNames[id] ?? null)),
  );
  $effect(() => {
    ui.edited = dirty;
  });

  const patch = (names: Names) => ({
    [PREF_KEYS.tabNames]: Object.keys(names).length ? names : null,
  });

  async function write(names: Names, undo: Names, title = 'Names saved') {
    const r = await savePrefs(patch(names));
    if (!r.ok) {
      ui.showError('Couldn’t save', 'Try again.');
      return;
    }
    text = asText();
    ui.showToast(title, '', () => {
      void savePrefs(patch(undo)).then((u) => {
        if (u.ok) text = asText();
        else ui.showError('Couldn’t save', 'Try again.');
      });
    });
  }

  async function save(e: Event) {
    e.preventDefault();
    const bad = TAB_IDS.find((id) => errors[id]);
    if (bad) {
      await tick();
      document.getElementById(`tn-${bad}`)?.focus();
      return;
    }
    await write(stored(text), { ...habits.prefs.tabNames });
  }

  const guard = () =>
    askToLeave(
      dirty,
      () => router.go('/appearance'),
      null,
      'Your changes on this page will be lost.',
    );
</script>

<AppShell
  title="Tab names"
  back={{ label: 'Appearance and names', to: '/appearance' }}
  sub
  wide
  {guard}
>
  <form class="page-body name-page" novalidate onsubmit={save}>
    <p class="name-lead">
      Used for the tab, the screen’s title and the browser tab. Up to 16 characters each; empty
      brings back the default.
    </p>
    {#each TAB_IDS as id (id)}
      <NameField
        id="tn-{id}"
        label={DEFAULT_TAB_NAMES[id]}
        bind:value={text[id]}
        def={DEFAULT_TAB_NAMES[id]}
        max={TAB_NAME_MAX}
        error={errors[id]}
      />
    {/each}
    <button class="btn btn-primary" type="submit" style="justify-content: center;">
      <span>Save</span>
    </button>
    <button
      type="button"
      class="btn-text"
      style="align-self: center;"
      onclick={() => void write({}, { ...habits.prefs.tabNames }, 'Names reset')}
    >
      Reset all names
    </button>
  </form>
</AppShell>
