<script lang="ts">
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let height = $state(0);
  // A toast raised under a modal panel waits for it to close, then holds for its 4 s.
  const waiting = $derived(ui.toastBlocked);
  $effect(() => {
    if (ui.toast && !waiting) ui.armToast();
  });

  // On a laptop the toast is as wide as the column it sits under, at most 480px (CSS).
  let colWidth = $state<string | undefined>();
  $effect(() => {
    void ui.toast?.id;
    const w = ui.laptop ? document.querySelector('.col-main')?.getBoundingClientRect().width : 0;
    colWidth = w ? `${w}px` : undefined;
  });

  // Scroll padding grows by the toast's height while one shows, so a focused box is never under it.
  $effect(() => {
    const root = document.documentElement;
    if (ui.toast && !waiting && height) root.style.setProperty('--gh-toast-h', `${height + 16}px`);
    else root.style.removeProperty('--gh-toast-h');
    return () => root.style.removeProperty('--gh-toast-h');
  });
</script>

<div class="toast-region" role="status" style:--gh-toast-w={colWidth}>
  {#if ui.toast && !waiting}
    {@const toast = ui.toast}
    {#key toast.id}
      <div class="toast-box">
        <div
          class="toast"
          class:error={toast.error}
          class:with-action={toast.error && toast.action}
          role={toast.error ? 'alert' : undefined}
          bind:offsetHeight={height}
        >
          {#if toast.error}
            <span class="toast-icon"><Icon name="alert" size={18} /></span>
            <span class="toast-title">{toast.title}</span>
            <span class="toast-line num">{toast.line}</span>
          {:else}
            <div class="toast-text">
              <span class="toast-title">{toast.title}</span>
              {#if toast.line}<span class="toast-line num">{toast.line}</span>{/if}
              {#each toast.extra ?? [] as more (more)}
                <span class="toast-line num">{more}</span>
              {/each}
            </div>
          {/if}
          {#if toast.error}
            {#if toast.action}
              {@const action = toast.action}
              <a
                class="toast-action"
                href={action.to}
                onclick={(e) => {
                  router.click(e, action.to);
                  if (e.defaultPrevented) ui.dismissToast();
                }}
              >
                {action.label}
              </a>
            {/if}
            <button
              type="button"
              class="toast-close"
              aria-label="Close"
              onclick={() => ui.dismissToast()}
            >
              <Icon name="close" size={18} stroke={2} />
            </button>
          {:else}
            {#if toast.xp}<span class="toast-xp num">+{toast.xp} XP</span>{/if}
            {#if toast.see}
              {@const see = toast.see}
              <a
                class="toast-undo"
                href={see.to}
                onclick={(e) => {
                  router.click(e, see.to);
                  if (e.defaultPrevented) ui.dismissToast();
                }}
              >
                {see.label}
              </a>
            {:else if toast.undo}
              <button
                type="button"
                class="toast-undo"
                onclick={() => {
                  toast.undo?.();
                  ui.dismissToast();
                }}
              >
                Undo
              </button>
            {/if}
          {/if}
        </div>
      </div>
    {/key}
  {/if}
</div>
