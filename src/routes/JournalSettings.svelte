<script lang="ts">
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import JournalChange from '../components/JournalChange.svelte';
  import JournalErase from '../components/JournalErase.svelte';
  import JournalLockLine from '../components/JournalLockLine.svelte';
  import JournalUnlock from '../components/JournalUnlock.svelte';
  import TitleOnly from '../components/TitleOnly.svelte';
  import { habits } from '../lib/habits.svelte';
  import { journal } from '../lib/journal.svelte';
  import { router } from '../lib/router.svelte';

  /** Settings › Journal, Change passphrase and Turn off journal (P2-JournalSettings, P2-JournalSettingsStates). */
  $effect(() => {
    if (habits.ready) journal.use();
  });
  const phase = $derived(journal.phase);
  const route = $derived(router.route);
  const back = $derived(
    route === '/settings/journal'
      ? ({ label: 'Settings', to: '/settings' } as const)
      : ({ label: 'Journal', to: '/settings/journal' } as const),
  );

  // Off, or not yet known: the passphrase form lives on the Journal tab.
  $effect(() => {
    if (phase === 'off') router.go('/journal');
  });
</script>

{#if phase === 'loading' || phase === 'arriving' || phase === 'off'}
  <TitleOnly route="/settings/journal" />
{:else if phase === 'locked'}
  <AppShell title="Journal" back={{ label: 'Settings', to: '/settings' }} editor wide nocapture>
    <div class="page-body"><JournalUnlock forgot={false} /></div>
  </AppShell>
{:else if phase !== 'unlocked'}
  <AppShell title="Journal" back={{ label: 'Settings', to: '/settings' }} editor wide nocapture>
    <div class="page-body"></div>
  </AppShell>
{:else if route === '/settings/journal'}
  <AppShell title="Journal" {back} sub wide>
    <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
      <JournalLockLine />
      <div class="row-box">
        <a
          class="list-row"
          href="/settings/journal/change"
          onclick={(e) => router.click(e, '/settings/journal/change')}
        >
          <Icon name="key" size={20} />
          <span class="row-main"><span class="row-title">Change passphrase</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a
          class="list-row"
          style="border-bottom: 0;"
          href="/settings/journal/off"
          onclick={(e) => router.click(e, '/settings/journal/off')}
        >
          <Icon name="trash" size={20} />
          <span class="row-main"><span class="row-title">Turn off journal</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
      </div>
      <p class="tip">It locks when GritHouse closes, or after 15 minutes in the background.</p>
    </div>
  </AppShell>
{:else if route === '/settings/journal/change'}
  <AppShell title="Journal" {back} editor wide nocapture>
    <div class="page-body"><JournalChange /></div>
  </AppShell>
{:else}
  <AppShell title="Journal" {back} editor wide nocapture>
    <div class="page-body"><JournalErase mode="off" /></div>
  </AppShell>
{/if}
