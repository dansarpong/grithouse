<script lang="ts">
  import Icon, { type IconName } from './Icon.svelte';

  let {
    icon,
    text,
    action,
    onaction,
  }: { icon: IconName; text: string; action?: string; onaction?: () => void } = $props();
</script>

<div class="banner" role="alert">
  <Icon name={icon} />
  <span>{text}</span>
  {#if action}<button type="button" onclick={onaction}>{action}</button>{/if}
</div>
