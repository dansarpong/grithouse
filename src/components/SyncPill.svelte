<script lang="ts">
  import { isPhone } from '../lib/device-label';
  import { status } from '../lib/status.svelte';
  import { ui } from '../lib/ui.svelte';
  import Icon from './Icon.svelte';

  const phone = isPhone();
  const device = phone ? 'phone' : 'device';
  const view = $derived(
    {
      'saved-locally': { icon: phone ? 'phone' : 'laptop', text: `Saved on this ${device}` },
      syncing: { icon: 'sync', text: 'Syncing' },
      synced: { icon: 'cloud', text: 'Synced' },
      offline: { icon: 'cloud-off', text: `Offline · ${status.waiting} waiting` },
    }[status.state] as { icon: 'phone' | 'laptop' | 'sync' | 'cloud' | 'cloud-off'; text: string },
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
