<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ACCENTS,
    DEFAULT_HUB_NAME,
    DEFAULT_LEVEL_NAMES,
    PREF_KEYS,
    THEMES,
    SPACINGS,
    moodWordsOf,
    type Accent,
    type Spacing,
    type Theme,
  } from '../core/prefs';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { currentStartDay } from '../core/week-change';
  import { fromLocalDate } from '../lib/dates';
  import { phoneNow, watchPhoneTheme } from '../lib/appearance';
  import { habits } from '../lib/habits.svelte';
  import { journal } from '../lib/journal.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router, type Route } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  $effect(() => {
    if (habits.ready && habits.prefs.journal) journal.use();
  });

  const p = $derived(habits.prefs);
  const THEME_NAMES: Record<Theme, string> = { light: 'Light', dark: 'Dark', match: 'Match phone' };
  const SPACING_NAMES: Record<Spacing, string> = { comfy: 'Comfy', compact: 'Compact' };
  const ACCENT_NAMES: Record<Accent, string> = {
    red: 'Red',
    blue: 'Blue',
    green: 'Green',
    ink: 'Ink',
  };
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  let phone = $state(phoneNow());
  onMount(() => watchPhoneTheme(() => (phone = phoneNow())));

  async function save(patch: Record<string, unknown>) {
    const r = await savePrefs(patch);
    if (!r.ok) ui.showError('Couldn’t save', 'Try again.');
  }

  const dayValue = $derived.by(() => {
    const list = p.weekStarts;
    const pend = list.find(([from]) => from > habits.today);
    const now = currentStartDay(
      list,
      typeof habits.weekStart === 'number' ? habits.weekStart : 1,
      habits.today,
    );
    const name = DAYS[now - 1]!;
    if (!pend) return name;
    const d = fromLocalDate(pend[0]).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
    });
    return `${name} · ${DAYS[pend[1] - 1]} from ${d}`;
  });
  const tabsValue = $derived(Object.keys(p.tabNames).length === 0 ? 'Default' : 'Custom');
  const levelValue = $derived(
    `${p.levelNames[0] ?? DEFAULT_LEVEL_NAMES[0]} … ${p.levelNames[4] ?? DEFAULT_LEVEL_NAMES[4]}`,
  );
  const moodValue = $derived(`${moodWordsOf(p)[0]} … ${moodWordsOf(p)[4]}`);
  const tagsValue = $derived.by(() => {
    if (journal.phase === 'locked') return 'Locked';
    if (journal.phase !== 'unlocked') return '';
    const all = journal.entries.flatMap((r) => (r.text?.tags ?? []).map((t) => t.toLowerCase()));
    const n = all.filter((t, i) => all.indexOf(t) === i).length;
    return n === 0 ? 'None' : String(n);
  });

  const rows = $derived<{ name: string; to: string; value: string; show: boolean }[]>([
    {
      name: 'Hub name',
      to: '/appearance/hub-name',
      value: habits.hubName ?? DEFAULT_HUB_NAME,
      show: true,
    },
    { name: 'Week starts on', to: '/appearance/week-start', value: dayValue, show: true },
    { name: 'Tab names', to: '/appearance/tab-names', value: tabsValue, show: true },
    { name: 'Level names', to: '/appearance/level-names', value: levelValue, show: true },
    { name: 'Mood words', to: '/appearance/mood-words', value: moodValue, show: true },
    {
      name: 'Journal tags',
      to: '/appearance/journal-tags',
      value: tagsValue,
      show: p.journal && (journal.phase === 'locked' || journal.phase === 'unlocked'),
    },
  ]);
  const shown = $derived(rows.filter((r) => r.show));

  function pickAccent(e: KeyboardEvent, i: number) {
    const step =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? -1
          : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + ACCENTS.length) % ACCENTS.length;
    void save({ [PREF_KEYS.accent]: ACCENTS[next] });
    const buttons = (e.currentTarget as HTMLElement).parentElement?.querySelectorAll('button');
    buttons?.[next]?.focus();
  }

  async function flip(key: 'tasks' | 'journal' | 'lists', title: string, kept: string | null) {
    const prefKey = PREF_KEYS[key];
    const on = !p[key];
    const r = await savePrefs({ [prefKey]: on });
    if (!r.ok) return ui.showError('Couldn’t save', 'Try again.');
    // The toast says the entries are kept locked: the key goes with the switch.
    if (!on && key === 'journal') await journal.lock();
    if (!on && kept)
      ui.showToast(`${title} turned off`, kept, () => void save({ [prefKey]: true }));
  }
</script>

<AppShell
  title="Appearance and names"
  back={ui.laptop ? { label: 'Settings', to: '/settings' } : { label: 'More', to: '/more' }}
  sub
  wide
>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <span class="field-label" id="ap-theme-l">Theme</span>
        <div role="group" aria-labelledby="ap-theme-l" class="segmented stack-theme">
          {#each THEMES as t (t)}
            <button
              type="button"
              aria-pressed={p.theme === t}
              onclick={() => save({ [PREF_KEYS.theme]: t })}
            >
              {THEME_NAMES[t]}
            </button>
          {/each}
        </div>
        {#if p.theme === 'match'}<span class="tip" style="margin: 0;">
            Match phone · {phone} now
          </span>{/if}
      </div>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <span class="field-label" id="ap-accent-l">Accent</span>
        <div role="radiogroup" aria-labelledby="ap-accent-l" class="accent-grid">
          {#each ACCENTS as a, i (a)}
            <button
              type="button"
              role="radio"
              aria-checked={p.accent === a}
              tabindex={p.accent === a ? 0 : -1}
              onclick={() => save({ [PREF_KEYS.accent]: a })}
              onkeydown={(e) => pickAccent(e, i)}
            >
              <span class="chip {a}" aria-hidden="true">
                {#if p.accent === a}<Icon name="tick" size={16} stroke={3} />{/if}
              </span>
              <span>{ACCENT_NAMES[a]}</span>
            </button>
          {/each}
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <span class="field-label" id="ap-spacing-l">Spacing</span>
        <div role="group" aria-labelledby="ap-spacing-l" class="segmented stack-spacing">
          {#each SPACINGS as s (s)}
            <button
              type="button"
              aria-pressed={p.spacing === s}
              onclick={() => save({ [PREF_KEYS.spacing]: s })}
            >
              {SPACING_NAMES[s]}
            </button>
          {/each}
        </div>
      </div>
    </div>
    <div>
      <div class="section-head"><h2 class="label">Names</h2></div>
      <div class="row-box">
        {#each shown as r, i (r.to)}
          <a
            class="list-row"
            href={r.to}
            style={i === shown.length - 1 ? 'border-bottom: 0;' : undefined}
            onclick={(e) => router.click(e, r.to as Route)}
          >
            <span class="row-main">
              <span class="row-title">{r.name}</span>
              <span class="row-sub"><span class="row-inline">{r.value}</span></span>
            </span>
            <span class="row-right num">{r.value}</span>
            <Icon name="chevron-right" size={18} />
          </a>
        {/each}
      </div>
    </div>
    <div>
      <div class="section-head"><h2 class="label">Modules</h2></div>
      {#each [{ id: 'tasks', title: 'Tasks and projects', desc: 'A Tasks tab, an Inbox and projects.', toast: 'Tasks', kept: 'Your tasks are kept.' }, { id: 'journal', title: 'Journal', desc: 'A private journal, encrypted on your device.', toast: 'Journal', kept: 'Your entries are kept, locked.' }, { id: 'lists', title: 'Reading and Ideas', desc: 'Two simple lists in More: books to read and ideas to keep.', toast: 'Reading and Ideas', kept: 'Your lists are kept.' }] as const as m (m.id)}
        <div class="switch-row">
          <div class="switch-text">
            <label for="sw-{m.id}" id="sw-{m.id}-l" class="row-title">{m.title}</label>
            <span class="row-sub">{m.desc}</span>
          </div>
          <button
            id="sw-{m.id}"
            type="button"
            class="switch"
            role="switch"
            aria-labelledby="sw-{m.id}-l"
            aria-checked={p[m.id]}
            onclick={() => flip(m.id, m.toast, m.kept)}
          >
            <span></span>
          </button>
        </div>
      {/each}
    </div>
  </div>
</AppShell>
