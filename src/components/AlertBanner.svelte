<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte';

  let {
    icon,
    text,
    action,
    onaction,
    role = 'alert',
  }: {
    icon: IconName;
    text: string;
    action?: string;
    onaction?: () => void;
    role?: 'alert' | 'status';
  } = $props();
</script>

<div class="banner" {role}>
  <Icon name={icon} />
  <span>{text}</span>
  {#if action}<button type="button" onclick={onaction}>{action}</button>{/if}
</div>
