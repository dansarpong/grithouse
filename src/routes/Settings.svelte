<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { auth } from '../lib/auth.svelte';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';

  const version = __APP_VERSION__.replace(/\.0$/, '');

  // "2 min ago" moves on while the screen is open.
  let now = $state(Date.now());
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 20_000);
    return () => clearInterval(timer);
  });
  const sync = $derived(status.view(auth.identity?.email ?? '', now));
</script>

<!-- Rows are added as their features ship (P1-NotBuiltYet): M5 Game, M6 Export and Week starts on. -->
<AppShell title="Settings" wide>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <div>
      <div class="section-head"><span class="label">Your data</span></div>
      <button
        class="list-row"
        type="button"
        data-testid="settings-sync"
        aria-haspopup="dialog"
        aria-expanded={ui.panel === 'sync'}
        onclick={(e) => ui.toggle('sync', e.currentTarget)}
      >
        <Icon name="sync" size={20} />
        <span class="row-main">
          <span class="row-title">Sync</span>
          <span class="row-sub">{sync.pill}</span>
        </span>
        <span class="row-right num">{sync.lastSynced}</span>
        <Icon name="chevron-right" size={18} />
      </button>
      <a
        class="list-row"
        href="/settings/deleted"
        style="border-bottom: 0;"
        onclick={(e) => router.click(e, '/settings/deleted')}
      >
        <Icon name="restore" size={20} />
        <span class="row-main">
          <span class="row-title">Recently deleted</span>
          <span class="row-sub">Kept for 30 days</span>
        </span>
        <span class="row-right num">{habits.ready ? habits.deleted.length || 'None' : ''}</span>
        <Icon name="chevron-right" size={18} />
      </a>
    </div>
    <div>
      <div class="section-head"><span class="label">Account</span></div>
      <div class="list-row">
        <Icon name="mail" size={20} />
        <span class="row-main">
          <span class="row-title">{auth.identity?.email}</span>
          <span class="row-sub">Signed in with email link</span>
        </span>
      </div>
      <button
        class="list-row"
        type="button"
        style="border-bottom: 0;"
        onclick={() => auth.signOut()}
      >
        <Icon name="arrow-right" size={20} />
        <span class="row-main"><span class="row-title">Sign out</span></span>
      </button>
    </div>
    <div style="display: flex; gap: 10px; align-items: flex-start;">
      <Icon name="shield" size={16} class="shield" />
      <span class="tip" style="margin: 0;">
        No ads, no trackers, data never sold. GritHouse {version}
      </span>
    </div>
  </div>
</AppShell>
