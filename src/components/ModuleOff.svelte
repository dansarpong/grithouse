<script lang="ts">
  import { MODULE_OFF_TEXT, type ModuleId } from '../lib/modules';
  import { router } from '../lib/router.svelte';
  import AppShell from './AppShell.svelte';

  let { module, title }: { module: ModuleId; title: string } = $props();
</script>

<AppShell {title} sub wide>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
    <p class="body">{MODULE_OFF_TEXT[module]}</p>
    <a
      class="btn-text"
      href="/appearance"
      style="align-self: flex-start;"
      onclick={(e) => router.click(e, '/appearance')}
    >
      Turn it on in Appearance and names
    </a>
  </div>
</AppShell>
