<script lang="ts">
  import { daysLeft, PURGE_AFTER_DAYS } from '../core';
  import { auth } from '../lib/auth.svelte';
  import { moreDaysText } from '../lib/deleted-text';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import AppShell from './AppShell.svelte';
  import Icon from './Icon.svelte';
  import TitleOnly from './TitleOnly.svelte';

  /** What isn't here (P1-NotFoundStates, #95): an address, or a habit, goal, task or project by id. */
  let {
    kind,
    id = '',
    route = '/not-found',
  }: {
    kind: 'page' | 'habit' | 'goal' | 'task' | 'project';
    id?: string;
    route?: string;
  } = $props();

  const gone = $derived(
    kind === 'habit'
      ? habits.deleted.find((h) => h.id === id)
      : kind === 'goal'
        ? habits.deletedGoals.find((g) => g.id === id)
        : kind === 'task'
          ? habits.deletedTask(id)
          : kind === 'project'
            ? habits.deletedProject(id)
            : undefined,
  );
  const name = $derived(gone ? ('title' in gone ? gone.title : gone.name) : '');
  const days = $derived.by(() => {
    if (kind === 'page') return PURGE_AFTER_DAYS;
    const seen = habits.deletedSeen[`${kind}:${id}`] ?? null;
    return seen === null
      ? PURGE_AFTER_DAYS
      : daysLeft(seen, new Date(Date.now() + habits.serverOffset));
  });
  // A new device may not have the id yet: while its first sync runs the title row waits for it.
  const waiting = $derived(
    (kind === 'habit' || kind === 'goal') &&
      !gone &&
      !habits.synced &&
      status.online &&
      !status.failure,
  );
  const signedOut = $derived(auth.status !== 'signed-in');

  // Tasks and projects keep the M7 screen: Back to Tasks, the Tasks tab current.
  const m7 = $derived(kind === 'task' || kind === 'project');
  $effect(() => {
    if (waiting) return;
    ui.nameOverride = 'Not found';
    const noTab = !m7;
    if (noTab) ui.noTab = true;
    return () => {
      ui.nameOverride = null;
      if (noTab) ui.noTab = false;
    };
  });

  function openDeleted(e: MouseEvent) {
    ui.focusDeleted = `${kind}:${id}`;
    router.click(e, '/settings/deleted');
  }
</script>

{#if waiting}
  <TitleOnly {route} />
{:else if signedOut}
  <main class="load-failed">
    <header class="lf-head"><span class="lf-mark">GritHouse</span></header>
    <div class="lf-body">
      <h1 class="lf-title" tabindex="-1">This page isn’t here.</h1>
      <p class="body">The link may be old or mistyped.</p>
      <div class="lf-actions">
        <a class="btn btn-primary btn-center" href="/" onclick={(e) => router.click(e, '/')}>
          <span>Go to sign in</span>
        </a>
      </div>
    </div>
  </main>
{:else}
  <AppShell
    title="Not found"
    back={m7 ? { label: 'Tasks', to: '/tasks' } : undefined}
    sub={m7}
    bare
    nosync={!m7}
  >
    <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
      {#if m7}
        <Icon name="tasks" size={32} stroke={2} />
      {:else if kind === 'goal' && !gone}
        <Icon name="flag" size={32} stroke={2} />
      {/if}
      {#if gone}
        <h1 class="title2" tabindex="-1">This {kind} was deleted.</h1>
        <p class="body" style="font-size: 0.875rem;">
          “{name}” is in Recently deleted {moreDaysText(days)}. Restore it to bring {kind ===
            'habit' || kind === 'goal'
            ? 'back its history'
            : 'it back'}.
        </p>
        <a
          class="btn btn-primary"
          style="justify-content: center;"
          href="/settings/deleted"
          onclick={openDeleted}
        >
          <span>Open Recently deleted</span>
        </a>
      {:else if kind === 'page'}
        <h1 class="title2" tabindex="-1">This page isn’t here.</h1>
        <p class="body" style="font-size: 0.875rem;">The link may be old or mistyped.</p>
        <a
          class="btn btn-primary"
          style="justify-content: center;"
          href="/"
          onclick={(e) => router.click(e, '/')}
        >
          <span>Go to Today</span>
        </a>
      {:else if kind === 'goal'}
        <h1 class="title2" tabindex="-1">This goal isn’t here.</h1>
        <p class="body" style="font-size: 0.875rem;">
          It may have been deleted, or it belongs to another account. Deleted goals stay in Recently
          deleted for 30 days.
        </p>
        <a
          class="btn btn-primary"
          style="justify-content: center;"
          href="/goals"
          onclick={(e) => router.click(e, '/goals')}
        >
          <span>Go to Goals</span>
        </a>
        <div style="display: flex; justify-content: center;">
          <a
            class="btn-text"
            href="/settings/deleted"
            onclick={(e) => router.click(e, '/settings/deleted')}
          >
            Recently deleted
          </a>
        </div>
      {:else}
        <h1 class="title2" tabindex="-1">This {kind} isn’t here.</h1>
        <p class="body" style="font-size: 0.875rem;">
          It may have been deleted for good, or it belongs to another account.
        </p>
        <a
          class="btn btn-primary"
          style="justify-content: center;"
          href={kind === 'habit' ? '/' : '/tasks'}
          onclick={(e) => router.click(e, kind === 'habit' ? '/' : '/tasks')}
        >
          <span>{kind === 'habit' ? 'Go to Today' : 'Go to Tasks'}</span>
        </a>
      {/if}
    </div>
  </AppShell>
{/if}
