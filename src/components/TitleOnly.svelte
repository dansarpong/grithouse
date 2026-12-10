<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import { idsOf, type Route } from '../lib/route';
  import AppShell from './AppShell.svelte';

  /** A screen that is still on its way: only its title row, no body (P1-LoadingStates, #94, #116). */
  let { route }: { route: string } = $props();

  // Each screen's own title row: the item's name from the store, an editor's top bar with Back.
  const row = $derived.by(
    (): { title: string; editor?: boolean; back?: { label: string; to: Route }; sub?: boolean } => {
      const ids = idsOf(route as Route);
      if (route === '/habits/new' || ids.habitId)
        return {
          title: ids.habitId ? 'Edit habit' : 'New habit',
          editor: true,
          back: { label: 'Today', to: '/' },
        };
      if (route === '/goals/new' || ids.goalEditing)
        return {
          title: ids.goalEditing ? 'Edit goal' : 'New goal',
          editor: true,
          back: { label: 'Goals', to: ids.goalId ? `/goals/${ids.goalId}` : '/goals' },
        };
      if (route === '/projects/new' || ids.projectEditing)
        return {
          title: ids.projectEditing ? 'Edit project' : 'New project',
          editor: true,
          back: { label: 'Tasks', to: '/tasks' },
        };
      if (ids.taskId)
        return { title: 'Task', editor: true, back: { label: 'Tasks', to: '/tasks' } };
      if (ids.projectId)
        return {
          title: habits.project(ids.projectId)?.name ?? 'Tasks',
          back: { label: 'Tasks', to: '/tasks' },
          sub: true,
        };
      if (ids.goalId)
        return {
          title: habits.goal(ids.goalId)?.name ?? 'Goals',
          back: { label: 'Goals', to: '/goals' },
          sub: true,
        };
      if (route === '/settings/deleted')
        return {
          title: 'Recently deleted',
          back: { label: 'Settings', to: '/settings' },
          sub: true,
        };
      if (route.startsWith('/journal/') && route !== '/journal/forgot')
        return { title: 'Journal', editor: true, back: { label: 'Journal', to: '/journal' } };
      if (route.startsWith('/settings/journal'))
        return { title: 'Journal', back: { label: 'Settings', to: '/settings' }, sub: true };
      if (route === '/habits') return { title: 'Habits', back: { label: 'Today', to: '/' } };
      if (route === '/trends')
        return { title: 'Trends', back: { label: 'More', to: '/more' }, sub: true };
      if (route === '/quests' || route === '/achievements')
        return {
          title: route === '/quests' ? 'This week’s quests' : 'Achievements',
          back: { label: 'More', to: '/more' },
          sub: true,
        };
      return {
        title:
          {
            '/goals': 'Goals',
            '/tasks': 'Tasks',
            '/results': 'Results',
            '/settings': 'Settings',
            '/journal': 'Journal',
            '/more': 'More',
          }[route] ?? 'Today',
      };
    },
  );
</script>

<div data-wait>
  <AppShell title={row.title} editor={row.editor} back={row.back} sub={row.sub} />
</div>
