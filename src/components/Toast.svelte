<script lang="ts">
  import { router } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  let height = $state(0);

  // Scroll padding follows the dock's real height (one row of tabs, or two at large text).
  $effect(() => {
    const dock = document.querySelector('.dock')!;
    const watch = new ResizeObserver(() =>
      document.documentElement.style.setProperty('--gh-dock-h', dock.clientHeight + 'px'),
    );
    watch.observe(dock);
    return () => watch.disconnect();
  });

  // Scroll padding grows by the toast's height while one shows, so a focused box is never under it.
  $effect(() => {
    const root = document.documentElement;
    if (ui.toast && height) root.style.setProperty('--gh-toast-h', `${height + 16}px`);
    return () => root.style.removeProperty('--gh-toast-h');
  });
</script>

<div class="toast-region" role="status">
  {#if ui.toast}
    {@const toast = ui.toast}
    {#key toast.id}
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
            <span class="toast-line num">{toast.line}</span>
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
      </div>
    {/key}
  {/if}
</div>
