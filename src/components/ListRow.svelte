<script lang="ts">
  import type { ListItem } from '../core';
  import { sectionName, subOf } from '../core/lists';
  import { habits } from '../lib/habits.svelte';
  import { router } from '../lib/router.svelte';
  import Icon from './Icon.svelte';

  let { item, selected = false }: { item: ListItem; selected?: boolean } = $props();

  const href = $derived(`/lists/${item.list}/${item.id}` as const);
  const sub = $derived(subOf(item, habits.today));
</script>

<div class="list-box">
  <a
    class="list-link"
    class:selected
    {href}
    aria-label={`${item.title}, ${sectionName(item.list, item.status).toLowerCase()}`}
    aria-current={selected ? 'true' : undefined}
    onclick={(e) => router.click(e, href)}
  >
    <Icon name={item.list === 'reading' ? 'book' : 'bulb'} size={20} />
    <span class="list-body">
      <span class="list-title">{item.title}</span>
      {#if sub}<span class="list-sub num">{sub}</span>{/if}
    </span>
    <Icon name="chevron-right" size={18} />
  </a>
</div>
