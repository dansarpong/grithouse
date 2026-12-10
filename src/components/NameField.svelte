<script lang="ts">
  import { showCount } from '../core/names';
  import { codePoints } from '../core/prefs';
  import FieldError from './FieldError.svelte';

  let {
    id,
    label,
    value = $bindable(),
    def,
    max,
    hint,
    error = '',
    reset = true,
    stop = false,
    oninput,
  }: {
    id: string;
    label: string;
    value: string;
    /** The default, shown as "Default: <def>" and brought back by Reset. */
    def?: string;
    max: number;
    /** Replaces "Default: <def>" (the hub name's line). */
    hint?: string;
    error?: string;
    /** Whether a changed value offers Reset. */
    reset?: boolean;
    /** The field stops typing at the limit instead of reporting it. */
    stop?: boolean;
    oninput?: () => void;
  } = $props();

  const line = $derived(hint ?? (def === undefined ? '' : `Default: ${def}`));
  const changed = $derived(reset && def !== undefined && value.trim() !== def);
</script>

<div class="name-row">
  <div class="field name-field">
    <label for={id}>{label}</label>
    <input
      {id}
      type="text"
      dir="auto"
      autocomplete="off"
      maxlength={stop ? max : undefined}
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? `${id}-err` : `${id}-hint`}
      bind:value
      {oninput}
    />
    {#if error}
      <FieldError id="{id}-err" text={error} />
    {:else}
      <span class="hint name-hint" id="{id}-hint">
        <span>{line}</span>
        {#if showCount(value, max)}<span class="num">{codePoints(value.trim())} / {max}</span>{/if}
      </span>
    {/if}
  </div>
  {#if changed}
    <button
      type="button"
      class="btn-text name-reset"
      aria-label="Reset {label}"
      onclick={() => {
        value = def ?? '';
        oninput?.();
      }}
    >
      Reset
    </button>
  {/if}
</div>
