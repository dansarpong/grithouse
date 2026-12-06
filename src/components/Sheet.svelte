<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let {
    title,
    icon,
    closeLabel = 'Close',
    children,
  }: { title: string; icon?: IconName; closeLabel?: string; children: Snippet } = $props();

  let dialog: HTMLElement | undefined = $state();

  onMount(() => {
    dialog?.focus();
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.key !== 'Tab' || ui.laptop || !dialog) return;
    const items = [
      ...dialog.querySelectorAll<HTMLElement>('button, a[href], input, [tabindex="0"]'),
    ];
    if (items.length === 0) return;
    const first = items[0]!;
    const last = items[items.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape') ui.close();
  }}
/>
{#if !ui.laptop}
  <div class="scrim" role="presentation" onclick={() => ui.close()}></div>
{/if}
<div
  class="sheet"
  role="dialog"
  aria-modal={ui.laptop ? 'false' : 'true'}
  aria-label={title}
  tabindex="-1"
  bind:this={dialog}
  {onkeydown}
>
  <div class="sheet-grab"><span></span></div>
  <div class="sheet-head">
    <div class="sheet-title">
      {#if icon}<Icon name={icon} size={22} />{/if}
      <h2 class="title2">{title}</h2>
    </div>
    <button class="close" type="button" aria-label={closeLabel} onclick={() => ui.close()}>
      <Icon name="close" size={22} />
    </button>
  </div>
  {@render children()}
</div>
