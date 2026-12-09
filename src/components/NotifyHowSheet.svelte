<script lang="ts">
  import { allowStep } from '../lib/reminder-text';
  import { reminders } from '../lib/reminders.svelte';
  import Sheet from './Sheet.svelte';

  // Only the reader's own browser is shown (P2-ReminderPermission 04).
  const step = $derived(allowStep(navigator.userAgent, reminders.env.ios));
</script>

<Sheet title="Allow notifications" modal>
  <p class="body" style="margin: 0;">{step}</p>
  <p class="tip" style="margin: 0;">Come back here: reminders start by themselves.</p>
</Sheet>
