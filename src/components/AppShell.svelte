<script lang="ts">
  import type { Snippet } from 'svelte';
  import { DEFAULT_HUB_NAME, DEFAULT_TAB_NAMES, tabName } from '../core/prefs';
  import { tabOf } from '../lib/titles';
  import { habits } from '../lib/habits.svelte';
  import { router, type Route } from '../lib/router.svelte';
  import { ui } from '../lib/ui.svelte';
  import HelpButton from './HelpButton.svelte';
  import Icon from './Icon.svelte';
  import Nav from './Nav.svelte';
  import SyncPill from './SyncPill.svelte';
  import Toast from './Toast.svelte';

  let {
    title,
    dateRight = '',
    dateLabel = '',
    label = '',
    status = '',
    compact = false,
    sub = false,
    back,
    editor = false,
    wide = false,
    split = false,
    children,
    aside,
    action,
    lead,
    bare = false,
    huge = false,
    nonav = false,
    nosync = false,
    phoneBack = false,
    nocapture = false,
    spanTitle = false,
    guard,
  }: {
    title: string;
    dateRight?: string;
    dateLabel?: string;
    label?: string;
    /** "N of M done": under the title on the right on a phone, beside Help on a laptop. */
    status?: string;
    /** The smaller H1 of a past day. */
    compact?: boolean;
    /** A subpage title (Recently deleted): 40px on a phone, 56px on a laptop. */
    sub?: boolean;
    /** The screen this one returns to: a chevron in the phone top bar, "‹ Today" over the laptop H1. */
    back?: { label: string; to: Route };
    /**
     * An editor: on a phone the title is the top bar's label (no sync pill, no bottom nav); on a
     * laptop it is the H1 of the title row.
     */
    editor?: boolean;
    /** One column, no aside: the list fills the main area. */
    wide?: boolean;
    /** A list column beside a detail pane (Goals on a laptop). */
    split?: boolean;
    children?: Snippet;
    aside?: Snippet;
    /** A control at the end of the title row, before Help on a laptop. */
    action?: Snippet;
    /** Content above the title (a goal's status tag). */
    lead?: Snippet;
    /** No title row: the screen's own heading stands in (a goal that isn't there). */
    bare?: boolean;
    /** The 72px laptop H1 of Welcome back. */
    huge?: boolean;
    /** No bottom nav on a phone (Welcome back). */
    nonav?: boolean;
    /** No sync pill in the phone top bar (Not found). */
    nosync?: boolean;
    /** Back is for the phone's top bar only: a laptop reaches this screen from its sidebar (Reminders). */
    phoneBack?: boolean;
    /** No capture + in the top bar: a writing or one-job screen (the journal's entry, unlock and passphrase screens). */
    nocapture?: boolean;
    /** Laptop: the title row spans the whole main area, with the columns under its rule (L1-WelcomeBack). */
    spanTitle?: boolean;
    /** Asked before Back leaves: true means it asked a question instead (an unsaved editor). */
    guard?: () => boolean;
  } = $props();

  const tabCount = $derived(3 + (habits.prefs.tasks ? 1 : 0) + (habits.prefs.journal ? 1 : 0));

  // A tab's own screen shows the name the user gave the tab; every other title is as passed.
  const shown = $derived.by(() => {
    const tab = tabOf(router.route);
    return tab && title === DEFAULT_TAB_NAMES[tab] ? tabName(habits.prefs, tab) : title;
  });

  function goBack(e: MouseEvent) {
    if (!back || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    if (guard?.()) return;
    router.go(back.to);
  }
</script>

{#snippet captureButton()}
  {#if habits.prefs.tasks}<button
      type="button"
      class="capture-btn"
      aria-label="Capture to inbox"
      aria-haspopup="dialog"
      onclick={(e) => ui.openCapture(e.currentTarget)}
    >
      <Icon name="plus" size={22} stroke={2.5} />
    </button>{/if}
{/snippet}

{#snippet titleRow(outside = false)}
  <div class="title-row" class:laptop-only={editor || outside} class:span={outside}>
    <div class="head-left">
      {#if back && !phoneBack}
        <a class="back-link laptop-only" href={back.to} onclick={goBack}>
          <Icon name="back" size={20} />{back.label}
        </a>
      {/if}
      {#if label}<span class="label muted">{label}</span>{/if}
      {#if dateLabel && !label}<span class="label muted laptop-only">{dateLabel}</span>{/if}
      {#if lead}{@render lead()}{/if}
      <h1
        class="display"
        class:compact
        class:sub
        class:huge
        class:long-word={/[^\s-]{12,}/.test(shown)}
        tabindex="-1"
      >
        {shown}
      </h1>
    </div>
    {#if dateRight}<span class="date-small phone-only">{dateRight}</span>{/if}
    {#if status}<span class="status num phone-only">{status}</span>{/if}
    {#if action}<div class="title-action">{@render action()}</div>{/if}
    <div class="head-right laptop-only">
      {#if status}<span class="status num">{status}</span>{/if}
      {#if !editor && !nonav && !nocapture}{@render captureButton()}{/if}
      {#if !(split && aside)}<HelpButton />{/if}
    </div>
  </div>
{/snippet}

<div class="shell">
  <nav class="sidebar" aria-label="Main">
    <div class="sidebar-brand">
      <span class="brand-name" dir="auto">{habits.hubName ?? DEFAULT_HUB_NAME}</span>
    </div>
    <Nav variant="side" />
    <div class="sidebar-foot"><SyncPill /></div>
  </nav>
  <div class="shell-main">
    <main class="page" class:editor-page={editor}>
      <div class="topbar-box">
        <div class="topbar">
          <div class="topbar-left">
            {#if back}
              <a
                class="help"
                href={back.to}
                aria-label="Back"
                style="margin: 0 0 0 -12px;"
                onclick={goBack}
              >
                <Icon name="back" size={24} />
              </a>
            {/if}
            {#if editor}
              <h1 class="label" tabindex="-1">{shown}</h1>
            {:else}
              <span class="label" class:back-label={!!back} dir={back ? undefined : 'auto'}>
                {back ? back.label : (habits.hubName ?? DEFAULT_HUB_NAME)}
              </span>
            {/if}
          </div>
          <div class="topbar-right">
            {#if !editor && !nosync}<SyncPill />{/if}
            {#if !editor && !nonav && !nocapture}<span class="phone-only">
                {@render captureButton()}
              </span>{/if}<HelpButton />
          </div>
        </div>
      </div>
      <!-- An editor's title row spans the whole main area; elsewhere it heads the first column. -->
      {#if (editor || spanTitle) && !bare}{@render titleRow(spanTitle)}{/if}
      <div class="cols" class:single={wide} class:split class:pin={nonav}>
        <div class="col-main">
          {#if !editor && !bare}
            {#if spanTitle}<div class="phone-only">
                {@render titleRow()}
              </div>{:else}{@render titleRow()}{/if}
          {/if}
          {@render children?.()}
        </div>
        {#if aside}
          <aside class="col-aside">{@render aside()}</aside>
        {:else if !wide}
          <div class="col-aside" aria-hidden="true"></div>
        {/if}
      </div>
    </main>
    <div class="dock">
      <Toast />
      {#if !editor && !nonav}
        <div class="nav-box">
          <nav class="bottom-nav" data-tabs={tabCount} aria-label="Main">
            <Nav variant="bottom" />
          </nav>
        </div>
      {/if}
    </div>
  </div>
</div>
