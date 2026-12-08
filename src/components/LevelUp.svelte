<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { firstXpDay, xpSpanDays } from '../core';
  import { levelName } from '../core/level-names';
  import { levelUpSentence } from '../lib/game-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let { level }: { level: number } = $props();
  const xp = habits.xp;
  const sentence = levelUpSentence({
    xp: xp.total,
    ticks: xp.ticks,
    weeks: xp.weeks,
    moods: xp.moods,
    days: xpSpanDays(firstXpDay(habits.xpData), habits.today),
  });
  let dialog: HTMLElement | undefined = $state();
  let head: HTMLElement | undefined = $state();

  // Focus starts on the heading so the bar, the close button and the number are in view (#78); the
  // rest of the page can't be reached while the dialog is open.
  onMount(() => {
    head?.focus({ preventScroll: true });
    const others = [...(dialog?.parentElement?.children ?? [])].filter(
      (e): e is HTMLElement => e !== dialog && e instanceof HTMLElement && !e.inert,
    );
    for (const e of others) e.inert = true;
    return () => {
      for (const e of others) e.inert = false;
    };
  });

  function close(then?: () => void) {
    const opener = ui.levelUpOpener;
    ui.levelUp = null;
    ui.levelUpOpener = null;
    if (then) then();
    else void tick().then(() => opener?.focus());
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab' && dialog) {
      const items = [...dialog.querySelectorAll<HTMLElement>('button, a[href]')];
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
</script>

<div
  class="level-up"
  role="dialog"
  aria-modal="true"
  aria-label="Level {level} reached"
  data-surface="signal"
  tabindex="-1"
  bind:this={dialog}
  {onkeydown}
>
  <div class="lu-bar">
    <span class="label">Level up</span>
    <button type="button" class="lu-close" aria-label="Close" onclick={() => close()}>
      <Icon name="close" size={22} stroke={2} />
    </button>
  </div>
  <div class="lu-body">
    <div class="lu-col">
      <h2
        class="lu-head"
        tabindex="-1"
        bind:this={head}
        aria-label="Level {level}, {levelName(level)}"
      >
        <span class="lu-n num" aria-hidden="true">{level}</span>
        <span class="lu-name" aria-hidden="true">{levelName(level)}</span>
      </h2>
      <p class="lu-line">{sentence}</p>
      <div class="lu-actions">
        <button type="button" class="lu-back" onclick={() => close()}> Back to today </button>
        <a
          class="lu-settings"
          href="/settings"
          onclick={(e) => {
            close(() => router.click(e, '/settings'));
          }}
        >
          Change game settings
        </a>
      </div>
    </div>
  </div>
</div>
