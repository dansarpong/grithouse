<script lang="ts">
  let { pct, hot = false, tall = 3 }: { pct: number; hot?: boolean; tall?: 3 | 4 | 8 } = $props();
</script>

<span class="bar h{tall}" class:hot aria-hidden="true"><i style:width="{pct}%"></i></span>
