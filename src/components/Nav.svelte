<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { router, type Route } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  let { variant }: { variant: 'bottom' | 'side' } = $props();

  type Item = { path: Route; label: string; icon: IconName };
  const HIGH: Item[] = [
    { path: '/', label: 'Today', icon: 'today' },
    { path: '/goals', label: 'Goals', icon: 'goals' },
    { path: '/tasks', label: 'Tasks', icon: 'tasks' },
    { path: '/journal', label: 'Journal', icon: 'pen' },
  ];
  // The phone folds Results and Settings into More; the sidebar keeps them under a rule (P2-NavM8).
  const GAME: Item[] = [
    { path: '/quests', label: 'Quests', icon: 'target' },
    { path: '/achievements', label: 'Achievements', icon: 'trophy' },
  ];
  const LOW = $derived<Item[]>([
    { path: '/results', label: 'Results', icon: 'results' },
    ...(habits.settings.game ? GAME : []),
    { path: '/reminders', label: 'Reminders', icon: 'bell' },
    { path: '/settings', label: 'Settings', icon: 'settings' },
  ]);
  const ITEMS = $derived(
    variant === 'bottom' ? [...HIGH, { path: '/more', label: 'More', icon: 'more' } as Item] : HIGH,
  );

  // Areas lives under Settings (the list, New area and Edit area); an area's own page belongs to Today.
  const isAreaManage = () =>
    router.route === '/areas' || router.route === '/areas/new' || router.areaEditing;

  // Today stays current on the screens it leads to: All habits and the habit editor. Tasks covers a task and its projects.
  const current = (path: Route) =>
    ui.noTab
      ? false
      : path === '/'
        ? router.route === '/' ||
          router.route.startsWith('/habits') ||
          (router.route.startsWith('/areas/') &&
            router.route !== '/areas/new' &&
            !router.areaEditing)
        : path === '/goals'
          ? router.route.startsWith('/goals')
          : path === '/tasks'
            ? router.route.startsWith('/tasks') || router.route.startsWith('/projects')
            : path === '/journal'
              ? router.route.startsWith('/journal')
              : path === '/settings'
                ? router.route.startsWith('/settings') || isAreaManage()
                : path === '/more'
                  ? router.route === '/more' ||
                    router.route === '/results' ||
                    router.route === '/quests' ||
                    router.route === '/achievements' ||
                    router.route === '/reminders' ||
                    /^\/(lists|appearance)/.test(router.route) ||
                    router.route.startsWith('/settings') ||
                    isAreaManage()
                  : router.route === path;

  function go(e: MouseEvent, path: Route) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.go(path);
  }
</script>

{#snippet link(item: Item)}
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
{/snippet}

{#each ITEMS as item (item.path)}{@render link(item)}{/each}
{#if variant === 'side'}
  <span class="nav-rule" aria-hidden="true"></span>
  {#each LOW as item (item.path)}{@render link(item)}{/each}
{/if}
