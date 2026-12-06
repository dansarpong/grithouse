<script lang="ts">
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const view = $derived(
    {
      'saved-locally': { icon: 'phone', text: 'Saved on this phone' },
      syncing: { icon: 'sync', text: 'Syncing' },
      synced: { icon: 'cloud', text: 'Synced' },
      offline: { icon: 'cloud-off', text: `Offline · ${status.waiting} waiting` },
    }[status.state] as { icon: 'phone' | 'sync' | 'cloud' | 'cloud-off'; text: string },
  );
</script>

<button
  type="button"
  class="pill"
  data-testid="sync-pill"
  aria-haspopup="dialog"
  aria-expanded={ui.panel === 'sync'}
  onclick={(e) => ui.toggle('sync', e.currentTarget)}
>
  <Icon name={view.icon} size={14} class={status.state === 'syncing' ? 'spin' : ''} />{view.text}
</button>
