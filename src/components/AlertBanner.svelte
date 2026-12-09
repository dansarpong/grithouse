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
    onaction?: (opener: HTMLElement) => void;
    role?: 'alert' | 'status';
  } = $props();
</script>

<div class="banner" {role}>
  <Icon name={icon} />
  <span>{text}</span>
  {#if action}<button type="button" onclick={(e) => onaction?.(e.currentTarget)}>
      {action}
    </button>{/if}
</div>
