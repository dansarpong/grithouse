<script lang="ts">
  import FieldError from './FieldError.svelte';

  let {
    id,
    label,
    value = $bindable(''),
    error = '',
    hint = '',
    readonly = false,
    autocomplete = 'new-password',
    shown = $bindable(false),
    input = $bindable(),
  }: {
    id: string;
    label: string;
    value?: string;
    error?: string;
    hint?: string;
    readonly?: boolean;
    autocomplete?: 'new-password' | 'current-password';
    shown?: boolean;
    input?: HTMLInputElement;
  } = $props();
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="pass-box" class:invalid={!!error}>
    <input
      {id}
      bind:this={input}
      bind:value
      type={shown ? 'text' : 'password'}
      {autocomplete}
      {readonly}
      spellcheck="false"
      autocapitalize="off"
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
    />
    <button
      type="button"
      aria-pressed={shown}
      aria-label="Show passphrase"
      onclick={() => (shown = !shown)}
    >
      {shown ? 'Hide' : 'Show'}
    </button>
  </div>
  {#if error}
    <FieldError id="{id}-err" text={error} />
  {:else if hint}
    <span class="hint" id="{id}-hint">{hint}</span>
  {/if}
</div>
