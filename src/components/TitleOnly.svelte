<script lang="ts">
  import { routeName } from '../lib/titles';
  import type { Route } from '../lib/router.svelte';
  import AppShell from './AppShell.svelte';

  /** A screen that is still on its way: only its title row, no body (P1-LoadingStates, #94). */
  let { route }: { route: string } = $props();
  const editor = $derived(/\/(new|edit)$|^\/habits\/[^/]+$/.test(route) && route !== '/habits');
</script>

<div data-wait>
  <AppShell title={routeName(route as Route)} {editor} />
</div>
