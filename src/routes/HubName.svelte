<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import NameField from '../components/NameField.svelte';
  import { lengthError, storedName } from '../core/names';
  import { DEFAULT_HUB_NAME, HUB_NAME_MAX } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router } from '../lib/router.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  let text = $state(habits.hubName ?? DEFAULT_HUB_NAME);
  const error = $derived(lengthError(text, HUB_NAME_MAX) ?? '');
  const dirty = $derived(storedName(text, DEFAULT_HUB_NAME) !== habits.hubName);
  $effect(() => {
    ui.edited = dirty;
  });

  async function save(e: Event) {
    e.preventDefault();
    if (error) {
      await tick();
      document.getElementById('hn')?.focus();
      return;
    }
    const before = habits.hubName;
    const next = storedName(text, DEFAULT_HUB_NAME);
    const r = await savePrefs({}, { hub_name: next });
    if (!r.ok) {
      ui.showError('Couldn’t save', 'Try again.');
      return;
    }
    text = next ?? DEFAULT_HUB_NAME;
    ui.showToast('Hub name saved', '', () => {
      void savePrefs({}, { hub_name: before }).then((u) => {
        if (u.ok) text = before ?? DEFAULT_HUB_NAME;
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
  title="Hub name"
  back={{ label: 'Appearance and names', to: '/appearance' }}
  sub
  wide
  {guard}
>
  <form class="page-body name-page" novalidate onsubmit={save}>
    <NameField
      id="hn"
      label="Hub name"
      bind:value={text}
      max={HUB_NAME_MAX}
      hint="Shown at the top of every screen. Up to 30 characters."
      reset={false}
      {error}
    />
    <p class="hint tip">Empty brings back “{DEFAULT_HUB_NAME}”.</p>
    <button class="btn btn-primary" type="submit" style="justify-content: center;">
      <span>Save</span>
    </button>
  </form>
</AppShell>
