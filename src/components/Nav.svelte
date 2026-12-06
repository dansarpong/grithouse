<script lang="ts">
  import { router, type Route } from '../lib/router.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let { variant }: { variant: 'bottom' | 'side' } = $props();

  const ITEMS: { path: Route; label: string; icon: IconName }[] = [
    { path: '/', label: 'Today', icon: 'today' },
    { path: '/goals', label: 'Goals', icon: 'goals' },
    { path: '/results', label: 'Results', icon: 'results' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  function go(e: MouseEvent, path: Route) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.go(path);
  }
</script>

{#each ITEMS as item (item.path)}
  <a
    href={item.path}
    aria-current={router.route === item.path ? 'page' : undefined}
    onclick={(e) => go(e, item.path)}
  >
    <Icon
      name={item.icon}
      size={variant === 'bottom' ? 20 : 18}
      stroke={router.route === item.path && variant === 'bottom' ? 2.4 : 2}
    />{item.label}
  </a>
{/each}
