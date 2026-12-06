<script lang="ts">
  import HelpButton from './HelpButton.svelte';
  import Icon from './Icon.svelte';
</script>

<main class="data-error">
  <div class="topbar">
    <div class="topbar-left"><span class="label">GritHouse</span></div>
    <div class="topbar-right"><HelpButton /></div>
  </div>
  <div class="data-error-body">
    <Icon name="alert" size={32} />
    <h1 class="title2" tabindex="-1">GritHouse can’t open your data in this browser.</h1>
    <p class="body">
      Nothing has been deleted. This happens in a private window, when the device is out of storage,
      when the browser blocks site data, or while GritHouse is updating in another tab.
    </p>
    <button
      class="btn btn-primary"
      type="button"
      style="justify-content: center;"
      onclick={() => location.reload()}
    >
      <span>Try again</span>
    </button>
    <span class="tip" style="margin: 0;">
      Still stuck? Close other GritHouse tabs and windows, then try again.
    </span>
  </div>
</main>
