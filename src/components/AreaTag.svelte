<script lang="ts">
  import { habits } from '../lib/habits.svelte';
  import Icon, { type IconName } from './Icon.svelte';

  /** The goal's area beside its status: icon and name, no border, not a link (#163f). */
  let { id }: { id: string | null } = $props();
  const area = $derived(habits.area(id));
</script>

{#if area}
  <span class="area-tag">
    <Icon name={area.icon as IconName} size={14} stroke={2} />{area.name}
  </span>
{/if}
