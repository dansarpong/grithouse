<script lang="ts">
  import { deviceLabel, isPhone } from '../lib/device-label';
  import Sheet from './Sheet.svelte';

  // M1 and M2 have one state: everything is saved on the device and syncing comes later.
  const phone = isPhone();
  const device = deviceLabel(navigator.userAgent, phone);
</script>

<Sheet title={`Saved on this ${phone ? 'phone' : 'device'}`} icon={phone ? 'phone' : 'laptop'}>
  <p class="body">
    Everything you log is saved on this device and works offline. Syncing with your other devices
    arrives in a later update.
  </p>
  <div class="facts">
    <div class="fact"><span>This device</span><span>{device}</span></div>
  </div>
</Sheet>
