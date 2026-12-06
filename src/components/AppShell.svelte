<script lang="ts">
  import type { Snippet } from 'svelte';
  import HelpButton from './HelpButton.svelte';
  import Nav from './Nav.svelte';
  import SyncPill from './SyncPill.svelte';

  let {
    title,
    dateRight = '',
    dateLabel = '',
    label = '',
    children,
    aside,
  }: {
    title: string;
    dateRight?: string;
    dateLabel?: string;
    label?: string;
    children?: Snippet;
    aside?: Snippet;
  } = $props();
</script>

<div class="shell">
  <nav class="sidebar" aria-label="Main">
    <div class="sidebar-brand">GritHouse</div>
    <Nav variant="side" />
    <div class="sidebar-foot"><SyncPill /></div>
  </nav>
  <div class="shell-main">
    <main class="page">
      <div class="topbar">
        <div class="topbar-left"><span class="label">GritHouse</span></div>
        <div class="topbar-right"><SyncPill /><HelpButton /></div>
      </div>
      <div class="cols">
        <div class="col-main">
          <div class="title-row">
            <div class="head-left">
              {#if label}<span class="label muted">{label}</span>{/if}
              {#if dateLabel && !label}<span class="label muted laptop-only">{dateLabel}</span>{/if}
              <h1 class="display" tabindex="-1">{title}</h1>
            </div>
            {#if dateRight}<span class="date-small phone-only">{dateRight}</span>{/if}
            <div class="head-right laptop-only"><HelpButton /></div>
          </div>
          {@render children?.()}
        </div>
        {#if aside}
          <aside class="col-aside">{@render aside()}</aside>
        {:else}
          <div class="col-aside" aria-hidden="true"></div>
        {/if}
      </div>
    </main>
    <nav class="bottom-nav" aria-label="Main"><Nav variant="bottom" /></nav>
  </div>
</div>
