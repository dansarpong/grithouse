<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import NameField from '../components/NameField.svelte';
  import { duplicateWords, lengthError, sameNames, storedName } from '../core/names';
  import {
    DEFAULT_ENERGY_WORDS,
    DEFAULT_MOOD_WORDS,
    MOOD_WORD_MAX,
    PREF_KEYS,
    energyWordsOf,
    moodWordsOf,
  } from '../core/prefs';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router } from '../lib/router.svelte';
  import { askToLeave } from '../lib/task-nav';
  import { ui } from '../lib/ui.svelte';

  type Words = { mood: (string | null)[]; energy: (string | null)[] };
  let moodF = $state(moodWordsOf(habits.prefs).map((v) => ({ v })));
  let energyF = $state(energyWordsOf(habits.prefs).map((v) => ({ v })));
  const mood = $derived(moodF.map((f) => f.v));
  const energy = $derived(energyF.map((f) => f.v));

  const problems = (words: string[], defaults: readonly string[]) => {
    const dup = duplicateWords(words, defaults);
    return words.map((w, i) =>
      dup[i] ? 'Each word needs to be different.' : (lengthError(w, MOOD_WORD_MAX) ?? ''),
    );
  };
  const moodErrors = $derived(problems(mood, DEFAULT_MOOD_WORDS));
  const energyErrors = $derived(problems(energy, DEFAULT_ENERGY_WORDS));
  const stored = (): Words => ({
    mood: mood.map((w, i) => storedName(w, DEFAULT_MOOD_WORDS[i]!)),
    energy: energy.map((w, i) => storedName(w, DEFAULT_ENERGY_WORDS[i]!)),
  });
  const dirty = $derived(
    !sameNames(stored().mood, habits.prefs.moodWords.mood) ||
      !sameNames(stored().energy, habits.prefs.moodWords.energy),
  );
  $effect(() => {
    ui.edited = dirty;
  });
  const preview = $derived(mood.map((w, i) => w.trim() || DEFAULT_MOOD_WORDS[i]!));

  const patch = (w: Words) => ({
    [PREF_KEYS.moodWords]: [...w.mood, ...w.energy].some((x) => x !== null) ? w : null,
  });
  const reload = () => {
    moodF = moodWordsOf(habits.prefs).map((v) => ({ v }));
    energyF = energyWordsOf(habits.prefs).map((v) => ({ v }));
  };

  async function save(e: Event) {
    e.preventDefault();
    const at = [
      ...moodErrors.map((x, i) => (x ? `mw-${i}` : '')),
      ...energyErrors.map((x, i) => (x ? `ew-${i}` : '')),
    ].find(Boolean);
    if (at) {
      await tick();
      document.getElementById(at)?.focus();
      return;
    }
    const before = habits.prefs.moodWords;
    const r = await savePrefs(patch(stored()));
    if (!r.ok) {
      ui.showError('Couldn’t save', 'Try again.');
      return;
    }
    reload();
    ui.showToast('Mood words saved', '', () => {
      void savePrefs(patch(before)).then((u) => {
        if (u.ok) reload();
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
  title="Mood words"
  back={{ label: 'Appearance and names', to: '/appearance' }}
  sub
  wide
  {guard}
>
  <form class="page-body name-page" novalidate onsubmit={save}>
    <p class="name-lead">
      The scale stays 1 to 5. Up to 10 characters each. Past days show the new words.
    </p>
    <div class="mood" inert aria-hidden="true">
      <span class="label">Preview</span>
      <div class="mood-scale" role="group">
        {#each preview as word, i (i)}
          <button type="button" tabindex="-1" aria-pressed="false">
            <span class="num mood-n">{i + 1}</span><span class="mood-w">{word}</span>
          </button>
        {/each}
      </div>
    </div>
    <div class="section-head"><h2 class="label">Mood</h2></div>
    {#each moodF as f, i (i)}
      <NameField
        id="mw-{i}"
        label={String(i + 1)}
        bind:value={f.v}
        def={DEFAULT_MOOD_WORDS[i]}
        max={MOOD_WORD_MAX}
        error={moodErrors[i]}
        stop
      />
    {/each}
    <div class="section-head"><h2 class="label">Energy</h2></div>
    {#each energyF as f, i (i)}
      <NameField
        id="ew-{i}"
        label={String(i + 1)}
        bind:value={f.v}
        def={DEFAULT_ENERGY_WORDS[i]}
        max={MOOD_WORD_MAX}
        error={energyErrors[i]}
        stop
      />
    {/each}
    <button class="btn btn-primary" type="submit" style="justify-content: center;">
      <span>Save</span>
    </button>
  </form>
</AppShell>
