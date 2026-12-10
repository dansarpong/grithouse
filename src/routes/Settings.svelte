<script lang="ts">
  import { onMount } from 'svelte';
  import AppShell from '../components/AppShell.svelte';
  import Icon from '../components/Icon.svelte';
  import SourceBlock from '../components/SourceBlock.svelte';
  import { auth } from '../lib/auth.svelte';
  import { isPhone } from '../lib/device-label';
  import { flipSwitch, setIntensity } from '../lib/game-write';
  import type { GameIntensity } from '../core';
  import { habits } from '../lib/habits.svelte';
  import { journal } from '../lib/journal.svelte';
  import { lists } from '../lib/lists.svelte';
  import { router } from '../lib/router.svelte';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';

  $effect(() => {
    if (habits.ready) {
      journal.use();
      lists.use();
    }
  });
  const journalValue = $derived(journal.settled ? (journal.on ? 'On' : 'Off') : '');
  const journalHref = $derived(journal.on ? '/settings/journal' : '/journal');

  // "2 min ago" moves on while the screen is open.
  let now = $state(Date.now());
  onMount(() => {
    const timer = setInterval(() => (now = Date.now()), 20_000);
    return () => clearInterval(timer);
  });
  const sync = $derived(status.view(auth.identity?.email ?? '', now));

  const deletedValue = $derived(
    habits.ready
      ? String(
          habits.deleted.length +
            habits.deletedGoals.length +
            habits.deletedTasks.length +
            habits.deletedProjects.length +
            lists.deleted.length || 'None',
        )
      : '',
  );
  // Which export is being made; the other button waits, and a second tap does nothing.
  let exporting = $state<'json' | 'csv' | null>(null);
  let exportFailed = $state(false);
  async function exportAs(kind: 'json' | 'csv') {
    if (exporting) return;
    exporting = kind;
    exportFailed = false;
    try {
      const name = await (await import('../lib/export')).downloadExport(kind, habits.today);
      ui.showToast('Export ready', name);
    } catch {
      exportFailed = true;
    } finally {
      exporting = null;
    }
  }
  const device = isPhone() ? 'phone' : 'device';
  // The Haptics row is left out on a device that can't vibrate.
  const LEVELS: { key: GameIntensity; label: string; desc: string }[] = [
    { key: 'off', label: 'Off', desc: 'No XP or levels. Ticks, goals and results stay.' },
    { key: 'subtle', label: 'Subtle', desc: 'A level line on Today and XP in the toast.' },
    {
      key: 'full',
      label: 'Full',
      desc: 'Adds the level card, the week’s quest on Today and XP on each row.',
    },
  ];
  const level = $derived<GameIntensity>(
    !habits.settings.game ? 'off' : habits.settings.full ? 'full' : 'subtle',
  );
  async function pick(key: GameIntensity) {
    if (key === level) return;
    if (ui.toast?.error && ui.toast.key === 'switch') ui.dismissToast();
    const r = await setIntensity(key);
    if (r.ok) {
      if (ui.toast?.error && ui.toast.key === 'switch') ui.dismissToast();
      return;
    }
    ui.showError(
      `Game is still ${LEVELS.find((l) => l.key === level)!.label}`,
      'That change wasn’t saved on this device. Pick it again to try again.',
      undefined,
      'switch',
    );
  }
  const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator;
</script>

{#snippet toggle(id: 'celebrations' | 'haptics', label: string, desc: string)}
  <div class="switch-row">
    <div class="switch-text">
      <label for="sw-{id}" id="sw-{id}-l" class="row-title">{label}</label>
      <span class="row-sub">{desc}</span>
    </div>
    <button
      id="sw-{id}"
      type="button"
      class="switch"
      role="switch"
      aria-labelledby="sw-{id}-l"
      aria-checked={habits.settings[id]}
      onclick={() => flipSwitch(id, label)}
    >
      <span></span>
    </button>
  </div>
{/snippet}

<AppShell title="Settings" wide>
  <div class="page-body list-column" style="display: flex; flex-direction: column; gap: 16px;">
    <div class="laptop-only" style="flex-direction: column;">
      <div class="section-head"><span class="label">Customize</span></div>
      <div class="row-box">
        <a
          class="list-row"
          href="/today/sections"
          onclick={(e) => router.click(e, '/today/sections')}
        >
          <Icon name="tasks" size={20} />
          <span class="row-main"><span class="row-title">Today’s sections</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
        <a
          class="list-row"
          href="/appearance"
          style="border-bottom: 0;"
          onclick={(e) => router.click(e, '/appearance')}
        >
          <Icon name="palette" size={20} />
          <span class="row-main"><span class="row-title">Appearance and names</span></span>
          <Icon name="chevron-right" size={18} />
        </a>
      </div>
    </div>
    <div>
      <div class="section-head"><span class="label">Game</span></div>
      <div class="field" style="gap: 8px;">
        <div class="segmented stack-game" role="group" aria-label="Game">
          {#each LEVELS as l (l.key)}
            <button type="button" aria-pressed={level === l.key} onclick={() => pick(l.key)}>
              {l.label}
            </button>
          {/each}
        </div>
        <span class="hint" id="game-desc" aria-live="polite">
          {LEVELS.find((l) => l.key === level)?.desc}
        </span>
      </div>
      {@render toggle(
        'celebrations',
        'Celebrations',
        `${habits.settings.game ? 'Tick and level-up animations' : 'The tick animation'}. Off automatically when your ${device} asks for reduced motion.`,
      )}
      {#if canVibrate}
        {@render toggle('haptics', 'Haptics', 'A short buzz on each tick.')}
      {/if}
    </div>
    <div>
      <div class="section-head"><span class="label">Areas</span></div>
      <div class="row-box">
        <a
          class="list-row"
          href="/areas"
          style="border-bottom: 0;"
          onclick={(e) => router.click(e, '/areas')}
        >
          <Icon name="target" size={20} />
          <span class="row-main">
            <span class="row-title">Areas</span>
            <span class="row-sub"><span class="row-inline">{habits.areas.length}</span></span>
          </span>
          <span class="row-right num">{habits.areas.length}</span>
          <Icon name="chevron-right" size={18} />
        </a>
      </div>
    </div>
    {#if journal.settled}
      <div>
        <div class="section-head"><span class="label">Journal</span></div>
        <div class="row-box">
          <a
            class="list-row"
            href={journalHref}
            style="border-bottom: 0;"
            onclick={(e) => router.click(e, journalHref)}
          >
            <Icon name="pen" size={20} />
            <span class="row-main">
              <span class="row-title">Journal</span>
              <span class="row-sub"><span class="row-inline">{journalValue}</span></span>
            </span>
            <span class="row-right num">{journalValue}</span>
            <Icon name="chevron-right" size={18} />
          </a>
        </div>
      </div>
    {/if}
    <div>
      <div class="section-head"><span class="label">Your data</span></div>
      <div class="row-box">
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
            <span class="row-sub">
              {sync.pill}<span class="row-inline">{' · ' + sync.lastSynced}</span>
            </span>
          </span>
          <span class="row-right num">{sync.lastSynced}</span>
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
      <div class="export-row">
        <span class="export-title"><Icon name="download" size={20} />Export everything</span>
        {#if exportFailed}
          <div class="banner plain fail-banner" role="alert">
            <Icon name="alert" size={18} />
            <span>
              The export couldn’t be made: GritHouse couldn’t read your data on this device. Tap
              JSON or CSV to try again.
            </span>
          </div>
        {/if}
        <div class="export-btns">
          {#each [['json', 'JSON'], ['csv', 'CSV']] as const as [kind, name] (kind)}
            <button
              class="btn btn-secondary"
              type="button"
              aria-busy={exporting === kind}
              aria-disabled={exporting !== null && exporting !== kind}
              onclick={() => exportAs(kind)}
            >
              {#if exporting === kind}
                <Icon name="sync" size={18} class="spin" /><span>Preparing…</span>
              {:else}
                <span>{name}</span>
              {/if}
            </button>
          {/each}
        </div>
        {#if journal.phase === 'unlocked'}
          <span class="tip">
            Includes your journal as plain text. Keep the file somewhere safe.
          </span>
        {:else if journal.phase === 'locked'}
          <span class="tip">
            Your journal is locked, so it’s left out. Unlock it to include it.
          </span>
        {/if}
      </div>
      <div class="row-box">
        <a
          class="list-row"
          href="/settings/deleted"
          style="border-bottom: 0;"
          onclick={(e) => router.click(e, '/settings/deleted')}
        >
          <Icon name="restore" size={20} />
          <span class="row-main">
            <span class="row-title">Recently deleted</span>
            <span class="row-sub">
              Kept for 30 days<span class="row-inline">{' · ' + deletedValue}</span>
            </span>
          </span>
          <span class="row-right num">{deletedValue}</span>
          <Icon name="chevron-right" size={18} />
        </a>
      </div>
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
      <div style="display: flex; flex-direction: column; gap: 12px;">
        <span class="tip" style="margin: 0;">No ads, no trackers, data never sold.</span>
        <SourceBlock />
      </div>
    </div>
  </div>
</AppShell>
