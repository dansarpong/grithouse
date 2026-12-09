<script lang="ts">
  import { reminders } from '../lib/reminders.svelte';
  import Sheet from './Sheet.svelte';

  // Only the reader's own browser is shown (P2-ReminderPermission 04).
  const ua = navigator.userAgent;
  const step = $derived(
    reminders.env.ios
      ? 'Open Settings › Notifications › GritHouse and turn on Allow Notifications.'
      : /Firefox\//.test(ua)
        ? 'Tap the icon left of the address, then clear the block next to Notifications.'
        : /Edg\/|Chrome\/|CriOS\//.test(ua)
          ? 'Tap the icon left of the address, then Permissions or Site settings › Notifications › Allow.'
          : 'Safari › Settings › Websites › Notifications, then set GritHouse to Allow.',
  );
</script>

<Sheet title="Allow notifications" modal>
  <p class="body" style="margin: 0;">{step}</p>
  <p class="tip" style="margin: 0;">Come back here: reminders start by themselves.</p>
</Sheet>
