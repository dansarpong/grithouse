<script lang="ts">
  /** The score ring (P2-AreaRings): an arc over a track, the number inside; "–" when nothing is due. */
  let {
    score,
    size = 60,
    stroke = 6,
  }: { score: number | null; size?: number; stroke?: number } = $props();

  const r = $derived((size - stroke) / 2);
  const c = $derived(2 * Math.PI * r);
</script>

<span class="ring-dial" class:full={score === 100} style:width="{size}px" style:height="{size}px">
  <svg width={size} height={size} viewBox="0 0 {size} {size}" aria-hidden="true">
    <circle cx={size / 2} cy={size / 2} {r} class="ring-track" stroke-width={stroke} />
    {#if score}
      <circle
        cx={size / 2}
        cy={size / 2}
        {r}
        class="ring-arc"
        stroke-width={stroke}
        stroke-dasharray={c.toFixed(1)}
        stroke-dashoffset={(c * (1 - score / 100)).toFixed(1)}
      />
    {/if}
  </svg>
  <span class="num ring-num" style:font-size={size > 70 ? '1.25rem' : undefined}>
    {score === null ? '–' : score}
  </span>
</span>
