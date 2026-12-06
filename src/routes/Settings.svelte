<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import { auth } from '../lib/auth.svelte';
  import { longDate } from '../lib/dates';

  const version = __APP_VERSION__.replace(/\.0$/, '');
</script>

<!-- Rows are added as their features ship (P1-NotBuiltYet): M3 Sync and Recently deleted, M5 Game, M6 Export and Week starts on. -->
<AppShell title="Settings" dateLabel={longDate(new Date())}>
  <div class="page-body" style="display: flex; flex-direction: column; gap: 16px;">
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
