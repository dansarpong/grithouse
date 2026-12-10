<script lang="ts">
  import { tick } from 'svelte';
  import type { ListItem } from '../core';
  import { orderForMove } from '../core/lists';
  import { failureKind } from '../lib/habits.svelte';
  import { lists } from '../lib/lists.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let { items, section }: { items: ListItem[]; section: string } = $props();

  let said = $state('');
  let box: HTMLElement | undefined = $state();
  // The drag in progress: the row held, and the index it would land at.
  let drag = $state<{ id: string; to: number } | null>(null);

  function failed(e: unknown) {
    ui.showError(
      'Couldn’t save.',
      failureKind(e) === 'full'
        ? 'This device is out of storage. Free up some space, then try again.'
        : 'Try again.',
    );
  }

  async function move(item: ListItem, index: number, by: -1 | 1) {
    const order = orderForMove(items, index, by);
    if (order === null) return;
    try {
      await lists.order(item.id, order);
    } catch (e) {
      failed(e);
      return;
    }
    said = `${item.title} moved to position ${index + by + 1} of ${items.length} in ${section}.`;
    await tick();
    // Focus stays on the button pressed; if the row reached an end it is disabled, so the other arrow takes it.
    const arrows = box?.querySelectorAll<HTMLButtonElement>(
      `[data-id="${item.id}"] .reorder-arrows button`,
    );
    const same = arrows?.[by === -1 ? 0 : 1];
    (same && !same.disabled ? same : arrows?.[by === -1 ? 1 : 0])?.focus();
  }

  const rest = $derived(drag ? items.filter((i) => i.id !== drag!.id) : []);
  const lineBefore = $derived(drag ? (rest[drag.to]?.id ?? null) : null);
  const lineEnd = $derived(!!drag && drag.to >= rest.length);

  const rowsOf = () => [...(box?.querySelectorAll<HTMLElement>('[data-id]') ?? [])];

  function indexAt(y: number, id: string): number {
    const rows = rowsOf().filter((r) => r.dataset.id !== id);
    let to = 0;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) to++;
    }
    return to;
  }

  function orderFor(id: string, to: number): number {
    const rest = items.filter((i) => i.id !== id);
    const before = rest[to - 1];
    const after = rest[to];
    if (before && after) return (before.sort_order + after.sort_order) / 2;
    if (before) return before.sort_order + 1;
    if (after) return after.sort_order - 1;
    return 0;
  }

  function start(e: PointerEvent, item: ListItem) {
    if (e.button !== 0) return;
    const grip = e.currentTarget as HTMLElement;
    grip.setPointerCapture(e.pointerId);
    drag = { id: item.id, to: items.findIndex((i) => i.id === item.id) };
    let scroller: ReturnType<typeof setInterval> | undefined;
    let y = e.clientY;
    const update = () => {
      if (drag) drag = { id: drag.id, to: indexAt(y, drag.id) };
    };
    const end = (commit: boolean) => {
      clearInterval(scroller);
      grip.removeEventListener('pointermove', onmove);
      grip.removeEventListener('pointerup', onup);
      grip.removeEventListener('pointercancel', oncancel);
      removeEventListener('keydown', onkey, true);
      const held = drag;
      drag = null;
      if (!commit || !held) return;
      const from = items.findIndex((i) => i.id === held.id);
      if (from === held.to) return;
      void lists.order(held.id, orderFor(held.id, held.to)).catch(failed);
    };
    const onmove = (ev: PointerEvent) => {
      y = ev.clientY;
      clearInterval(scroller);
      if (y < 48 || y > innerHeight - 48)
        scroller = setInterval(() => {
          scrollBy(0, y < 48 ? -12 : 12);
          update();
        }, 16);
      update();
    };
    const onup = () => end(true);
    const oncancel = () => end(false);
    const onkey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.stopPropagation();
        end(false);
      }
    };
    grip.addEventListener('pointermove', onmove);
    grip.addEventListener('pointerup', onup);
    grip.addEventListener('pointercancel', oncancel);
    addEventListener('keydown', onkey, true);
  }
</script>

<div bind:this={box}>
  <div role="list">
    {#each items as item, i (item.id)}
      {#if lineBefore === item.id}<div class="drop-line" role="presentation"></div>{/if}
      <div
        role="listitem"
        class="reorder-row"
        class:lifted={drag?.id === item.id}
        data-id={item.id}
      >
        <span
          class="reorder-grip"
          aria-hidden="true"
          role="presentation"
          onpointerdown={(e) => start(e, item)}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="3"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" />
          </svg>
        </span>
        <span class="reorder-name">{item.title}</span>
        <span class="reorder-arrows">
          <button
            type="button"
            aria-label={`Move ${item.title} up`}
            disabled={i === 0}
            onclick={() => move(item, i, -1)}
          >
            <Icon name="up" size={18} />
          </button>
          <button
            type="button"
            aria-label={`Move ${item.title} down`}
            disabled={i === items.length - 1}
            onclick={() => move(item, i, 1)}
          >
            <Icon name="down" size={18} />
          </button>
        </span>
      </div>
    {/each}
    {#if lineEnd}<div class="drop-line" role="presentation"></div>{/if}
  </div>
  <div role="status" class="sr-only">{said}</div>
</div>
