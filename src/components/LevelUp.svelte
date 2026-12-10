<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { claimLevel, clearLevelPending, giveBackLevel } from '../db/game';
  import { firstXpDay, xpSpanDays } from '../core';
  import { levelNameOf } from '../core/prefs';
  import { buzz } from '../lib/game';
  import { levelUpSentence } from '../lib/game-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  /** The level-up buzz: 30 ms, a 60 ms pause, 30 ms. */
  const LEVEL_BUZZ = [30, 60, 30];
  let { level }: { level: number } = $props();
  // The level shown is described as it was reached, however late the screen opens.
  function describe() {
    const { totals: xp, endDay } = habits.xpAtLevel(level);
    return levelUpSentence({
      xp: xp.total,
      ticks: xp.ticks,
      weeks: xp.weeks,
      moods: xp.moods,
      reviews: xp.reviews,
      quests: xp.quests,
      days: xpSpanDays(firstXpDay(habits.xpData), endDay),
    });
  }
  const sentence = describe();
  let dialog: HTMLElement | undefined = $state();
  let head: HTMLElement | undefined = $state();

  // The device's mark is raised as the screen opens, and only by the call that raised it: another
  // tab that showed this level first leaves this one with nothing to show. If this screen is gone
  // before the write resolves the claim is given back and the pending level waits for the next load.
  let shown = $state(false);
  onMount(() => {
    let gone = false;
    void habits
      .enqueue((db) => claimLevel(db, level))
      .then((claim) => {
        if (!claim?.raised) {
          if (!gone) {
            ui.levelUp = null;
            ui.levelUpOpener = null;
          }
          return;
        }
        if (gone) {
          void habits.enqueue((db) => giveBackLevel(db, level, claim.prev));
          return;
        }
        shown = true;
        buzz(LEVEL_BUZZ);
        void habits.enqueue((db) => clearLevelPending(db, level));
      });
    return () => {
      gone = true;
    };
  });

  // Focus starts on the heading so the bar, the close button and the number are in view (#78); the
  // rest of the page can't be reached while the dialog is open.
  $effect(() => {
    if (!shown || !dialog) return;
    head?.focus({ preventScroll: true });
    const others = [...(dialog.parentElement?.children ?? [])].filter(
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

{#if shown}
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
          aria-label="Level {level}, {levelNameOf(habits.prefs, level)}"
        >
          <span class="lu-n num" aria-hidden="true">{level}</span>
          <span class="lu-name" aria-hidden="true">{levelNameOf(habits.prefs, level)}</span>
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
{/if}
