<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import NameField from '../components/NameField.svelte';
  import { lengthError, sameNames, storedName } from '../core/names';
  import { DEFAULT_LEVEL_NAMES, LEVEL_BAND_LABELS, LEVEL_NAME_MAX, PREF_KEYS } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router } from '../lib/router.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  const asText = () => DEFAULT_LEVEL_NAMES.map((d, i) => habits.prefs.levelNames[i] ?? d);
  let fields = $state(asText().map((v) => ({ v })));
  const text = $derived(fields.map((f) => f.v));
  const errors = $derived(text.map((t) => lengthError(t, LEVEL_NAME_MAX) ?? ''));
  const stored = (t: readonly string[]) => t.map((v, i) => storedName(v, DEFAULT_LEVEL_NAMES[i]!));
  const dirty = $derived(!sameNames(stored(text), habits.prefs.levelNames));
  $effect(() => {
    ui.edited = dirty;
  });

  const patch = (names: (string | null)[]) => ({
    [PREF_KEYS.levelNames]: names.some((n) => n !== null) ? names : null,
  });

  async function save(e: Event) {
    e.preventDefault();
    const bad = errors.findIndex((x) => x);
    if (bad >= 0) {
      await tick();
      document.getElementById(`ln-${bad}`)?.focus();
      return;
    }
    const before = [...habits.prefs.levelNames];
    const r = await savePrefs(patch(stored(text)));
    if (!r.ok) {
      ui.showError('Couldn’t save', 'Try again.');
      return;
    }
    fields = asText().map((v) => ({ v }));
    ui.showToast('Names saved', '', () => {
      void savePrefs(patch(before)).then((u) => {
        if (u.ok) fields = asText().map((v) => ({ v }));
        else ui.showError('Couldn’t save', 'Try again.');
      });
    });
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
  title="Level names"
  back={{ label: 'Appearance and names', to: '/appearance' }}
  sub
  wide
  {guard}
>
  <form class="page-body name-page" novalidate onsubmit={save}>
    <p class="name-lead">One name for each band of levels. Up to 20 characters each.</p>
    {#each LEVEL_BAND_LABELS as label, i (label)}
      {@const f = fields[i]!}
      <NameField
        id="ln-{i}"
        {label}
        bind:value={f.v}
        def={DEFAULT_LEVEL_NAMES[i]}
        max={LEVEL_NAME_MAX}
        error={errors[i]}
      />
    {/each}
    <button class="btn btn-primary" type="submit" style="justify-content: center;">
      <span>Save</span>
    </button>
  </form>
</AppShell>
