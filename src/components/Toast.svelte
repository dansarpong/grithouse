<script lang="ts">
  import { ui } from '../lib/ui.svelte';
</script>

<div class="toast-region" role="status">
  {#if ui.toast}
    {@const toast = ui.toast}
    {#key toast.id}
      <div class="toast">
        <div class="toast-text">
          <span class="toast-title">{toast.title}</span>
          <span class="toast-line num">{toast.line}</span>
        </div>
        {#if toast.undo}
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
