<script lang="ts">
  import type { ListKind } from '../core';
  import { listName } from '../core/lists';
  import { router } from '../lib/router.svelte';
  import AppShell from './AppShell.svelte';

  let { kind }: { kind: ListKind } = $props();
</script>

<AppShell title={listName(kind)} back={{ label: 'More', to: '/more' }} wide>
  <div class="page-body list-column">
    <p class="body">Reading and Ideas is off.</p>
    <a class="btn-text" href="/appearance" onclick={(e) => router.click(e, '/appearance')}>
      Turn it on in Appearance and names
    </a>
  </div>
</AppShell>
