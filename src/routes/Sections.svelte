<script lang="ts">
  import { tick } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import type { SectionId, SectionPref } from '../core/prefs';
  import {
    listed,
    move,
    moved,
    moveTo,
    resetSections,
    SECTION_NAMES,
    setShown,
    toStored,
  } from '../core/sections';
  import { habits } from '../lib/habits.svelte';
  import { savePrefs } from '../lib/prefs-write';
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';

  const all = $derived(habits.prefs.sections);
  const rows = $derived(listed(all, habits.prefs));
  // Back goes to the page it came from: Today, Settings (the laptop's Customize rows) or More.
  const back =
    router.last === '/'
      ? { label: 'Today', to: '/' as const }
      : router.last === '/settings' || ui.laptop
        ? { label: 'Settings', to: '/settings' as const }
        : { label: 'More', to: '/more' as const };

  let announcement = $state('');
  let drag = $state<{ id: SectionId; from: number; to: number; dy: number } | null>(null);
  let rowEls: Record<string, HTMLElement | undefined> = {};

  async function save(next: SectionPref[]): Promise<boolean> {
    const r = await savePrefs({ sections: toStored(next) });
    if (r.ok) return true;
    ui.showError(
      'Couldn’t save.',
      r.kind === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
    return false;
  }

  async function step(id: SectionId, dir: -1 | 1) {
    const next = move(all, rows, id, dir);
    const at = listed(next, habits.prefs).findIndex((s) => s.id === id);
    announcement = moved(id, at + 1, rows.length);
    void save(next);
    await tick();
    const pressed = document.querySelector<HTMLButtonElement>(
      `[data-move="${id}-${dir === -1 ? 'up' : 'down'}"]`,
    );
    if (pressed && !pressed.disabled) pressed.focus();
    else
      document
        .querySelector<HTMLButtonElement>(`[data-move="${id}-${dir === -1 ? 'down' : 'up'}"]`)
        ?.focus();
  }

  function reset() {
    const before = all;
    void save(resetSections()).then((ok) => {
      if (ok) ui.showToast('Order reset', '', () => void save(before));
    });
  }

  function targetIndex(y: number): number {
    let best = 0;
    let dist = Infinity;
    rows.forEach((s, i) => {
      const r = rowEls[s.id]?.getBoundingClientRect();
      if (!r) return;
      const lift = drag?.id === s.id ? drag.dy : 0;
      const d = Math.abs(y - (r.top - lift + r.height / 2));
      if (d < dist) {
        dist = d;
        best = i;
      }
    });
    return best;
  }

  let startY = 0;
  function down(e: PointerEvent, id: SectionId, i: number) {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    startY = e.clientY;
    drag = { id, from: i, to: i, dy: 0 };
  }
  function moveDrag(e: PointerEvent) {
    if (!drag) return;
    drag = { ...drag, to: targetIndex(e.clientY), dy: e.clientY - startY };
    if (e.clientY < 48) scrollBy(0, -12);
    else if (e.clientY > innerHeight - 48) scrollBy(0, 12);
  }
  function up(e: PointerEvent) {
    const d = drag;
    drag = null;
    if (!d || e.type === 'pointercancel' || d.to === d.from) return;
    announcement = moved(d.id, d.to + 1, rows.length);
    void save(moveTo(all, rows, d.id, d.to));
  }
  function key(e: KeyboardEvent) {
    if (e.key === 'Escape' && drag) drag = null;
  }
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
</script>

<svelte:window onkeydown={key} />

<AppShell title="Today’s sections" {back} sub wide>
  <div class="page-body sec-column" style="display: flex; flex-direction: column; gap: 16px;">
    <p class="body sec-help">
      Drag the handle, or use the arrows. Hidden sections keep their data.
    </p>
    <div role="list" class="sec-list">
      {#each rows as s, i (s.id)}
        {@const name = SECTION_NAMES[s.id]}
        {#if drag && drag.to === i && drag.to !== drag.from && drag.to < drag.from}<div
            class="sec-drop"
            aria-hidden="true"
          ></div>{/if}
        <div
          role="listitem"
          class="sec-row"
          class:lift={drag?.id === s.id}
          class:off={!s.shown}
          bind:this={rowEls[s.id]}
          style={drag?.id === s.id && !reduced() ? `transform: translateY(${drag.dy}px);` : ''}
        >
          <span
            class="sec-grip"
            aria-hidden="true"
            onpointerdown={(e) => down(e, s.id, i)}
            onpointermove={moveDrag}
            onpointerup={up}
            onpointercancel={up}
          >
            <Icon name="grip" size={20} stroke={3} />
          </span>
          <span class="sec-name">
            <span class="sec-title">{name}</span>
            {#if s.id === 'freezes' && !habits.settings.game}
              <span class="row-sub">Shows when the game is on</span>
            {/if}
          </span>
          <span class="sec-controls">
            <button
              type="button"
              class="sec-arrow"
              data-move="{s.id}-up"
              aria-label="Move {name} up"
              disabled={i === 0}
              onclick={() => step(s.id, -1)}
            >
              <Icon name="up" size={18} />
            </button>
            <button
              type="button"
              class="sec-arrow second"
              data-move="{s.id}-down"
              aria-label="Move {name} down"
              disabled={i === rows.length - 1}
              onclick={() => step(s.id, 1)}
            >
              <Icon name="down" size={18} />
            </button>
            {#if s.id === 'habits'}
              <span class="sec-always">Always</span>
            {:else}
              <button
                type="button"
                class="switch"
                role="switch"
                aria-label="Show {name}"
                aria-checked={s.shown}
                onclick={() => void save(setShown(all, s.id, !s.shown))}
              >
                <span></span>
              </button>
            {/if}
          </span>
        </div>
        {#if drag && drag.to === i && drag.to !== drag.from && drag.to > drag.from}<div
            class="sec-drop"
            aria-hidden="true"
          ></div>{/if}
      {/each}
    </div>
    <span class="tip" style="margin: 0;">
      Habits can move but can’t be hidden: it’s what Today is for. The level line and the quest card
      follow Game in Settings.
    </span>
    <div>
      <button type="button" class="btn-text" onclick={reset}>Reset to default order</button>
    </div>
    <div role="status" class="sr-only">{announcement}</div>
  </div>
</AppShell>

<style>
  .sec-help {
    margin: 0;
    font-size: 0.875rem;
  }
  .sec-list {
    display: flex;
    flex-direction: column;
  }
  .sec-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: 8px;
    row-gap: 4px;
    min-height: 56px;
    padding: 4px 0;
    border-bottom: var(--gh-rule-list);
    box-sizing: border-box;
  }
  .sec-row.off {
    color: var(--gh-muted);
  }
  .sec-row.lift {
    padding: 4px 8px;
    border: 2px solid var(--gh-ink);
    background: var(--gh-surface);
    position: relative;
  }
  .sec-grip {
    width: 32px;
    height: 44px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--gh-muted);
    cursor: grab;
    touch-action: none;
  }
  .sec-grip:hover {
    color: var(--gh-ink);
  }
  .sec-name {
    flex: 1 1 6em;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sec-title {
    font-size: 0.9375rem;
    font-weight: 600;
  }
  .sec-controls {
    display: flex;
    align-items: center;
    margin-left: auto;
    flex: 0 0 auto;
  }
  .sec-arrow {
    width: 44px;
    height: 44px;
    border: 1px solid var(--gh-ink);
    background: transparent;
    color: var(--gh-ink);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .sec-arrow.second {
    margin-left: -1px;
    margin-right: 10px;
  }
  .sec-arrow:disabled {
    opacity: 0.35;
  }
  .sec-always {
    min-width: 52px;
    font-size: 0.75rem;
    color: var(--gh-muted);
    text-align: right;
  }
  .sec-drop {
    height: 3px;
    background: var(--gh-ink);
  }
</style>
