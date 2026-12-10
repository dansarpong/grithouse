<script lang="ts">
  import { reminders } from '../lib/reminders.svelte';
  import { ui } from '../lib/ui.svelte';
  import AlertBanner from './AlertBanner.svelte';
</script>

<!-- The iPhone note, or the one note for this device, in the fixed order of P2-ReminderPermission 09. -->
{#if reminders.iphone === 'old'}
  <AlertBanner
    icon="phone"
    role="status"
    text="This iPhone needs iOS 16.4 or later for reminders."
  />
{:else if reminders.iphone === 'home'}
  <AlertBanner
    icon="phone"
    role="status"
    text="On iPhone, reminders only work after you add GritHouse to your Home Screen."
    action="How"
    onaction={(opener) => ui.toggle('iphone-how', opener)}
  />
{:else if reminders.note === 'unsupported'}
  <AlertBanner
    icon="bell"
    role="status"
    text="This browser can’t show reminders. Your switches still work on your other devices."
  />
{:else if reminders.note === 'blocked'}
  <AlertBanner
    icon="bell"
    role="status"
    text="Notifications are blocked for GritHouse in this browser."
    action="How"
    onaction={(opener) => ui.toggle('notify-how', opener)}
  />
{:else if reminders.note === 'default'}
  <AlertBanner
    icon="bell"
    role="status"
    text="This device can’t show reminders until you allow notifications."
    action="Allow"
    onaction={() => void reminders.retry()}
  />
{:else if reminders.note === 'capped'}
  <AlertBanner
    icon="bell"
    role="status"
    text="10 devices already get reminders. Remove one under Devices that get reminders to add this one."
  />
{:else if reminders.note === 'failed'}
  <AlertBanner
    icon="alert"
    text="Reminders couldn’t be set up on this device."
    action="Try again"
    onaction={() => void reminders.retry()}
  />
{:else if reminders.note === 'offline'}
  <AlertBanner
    icon="cloud-off"
    role="status"
    text="Reminders start on this device once it’s online."
  />
{/if}
