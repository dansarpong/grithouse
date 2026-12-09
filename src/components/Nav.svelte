<script lang="ts">
  import { router, type Route } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let { variant }: { variant: 'bottom' | 'side' } = $props();

  const ITEMS: { path: Route; label: string; icon: IconName }[] = [
    { path: '/', label: 'Today', icon: 'today' },
    { path: '/goals', label: 'Goals', icon: 'goals' },
    { path: '/tasks', label: 'Tasks', icon: 'tasks' },
    { path: '/results', label: 'Results', icon: 'results' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ];

  // Today stays current on the screens it leads to: All habits and the habit editor. Tasks covers a task and its projects.
  const current = (path: Route) =>
    ui.noTab
      ? false
      : path === '/'
        ? router.route === '/' || router.route.startsWith('/habits')
        : path === '/goals'
          ? router.route.startsWith('/goals')
          : path === '/tasks'
            ? router.route.startsWith('/tasks') || router.route.startsWith('/projects')
            : path === '/settings'
              ? router.route.startsWith('/settings')
              : router.route === path;

  function go(e: MouseEvent, path: Route) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.go(path);
  }
</script>

{#each ITEMS as item (item.path)}
  <a
    href={item.path}
    aria-current={current(item.path) ? 'page' : undefined}
    onclick={(e) => go(e, item.path)}
  >
    <Icon
      name={item.icon}
      size={variant === 'bottom' ? 20 : 18}
      stroke={current(item.path) && variant === 'bottom' ? 2.4 : 2}
    />{item.label}
  </a>
{/each}
